import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app';
import { calculateLateFee, proratedRent } from '../src/utils/billing';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`PASS: ${message}`);
}

async function main() {
  // Pure billing maths first.
  assert(
    proratedRent(9000, '2026-11', new Date('2026-11-16T00:00:00Z')) === 4500,
    'pro-rata: joined 16 Nov, rent 9000 -> 4500 for 15/30 days',
  );
  assert(
    proratedRent(8500, '2026-12', new Date('2026-11-01T00:00:00Z')) === 8500,
    'full month stay -> full rent',
  );
  assert(
    calculateLateFee(
      new Date('2026-12-05T00:00:00Z'),
      3,
      50,
      new Date('2026-12-08T00:00:00Z'),
      9000,
    ) === 0,
    'no late fee inside grace period',
  );
  assert(
    calculateLateFee(
      new Date('2026-12-05T00:00:00Z'),
      3,
      50,
      new Date('2026-12-12T00:00:00Z'),
      9000,
    ) === 200,
    'late fee: 4 days after grace x Rs 50 = Rs 200',
  );

  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const server = app.listen(0);
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  const base = `http://127.0.0.1:${address.port}`;

  try {
    const registerRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Owner',
        email: 'owner@test.com',
        password: 'test1234',
      }),
    });
    const register = (await registerRes.json()) as { accessToken: string };
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${register.accessToken}`,
    };

    const property = (
      (await (
        await fetch(`${base}/api/properties`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Sunrise PG', city: 'Pune', area: 'Koregaon Park' }),
        })
      ).json()) as { property: { _id: string } }
    ).property;

    const roomData = (await (
      await fetch(`${base}/api/properties/${property._id}/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ floor: 2, roomNumber: '204', capacity: 2, rentPerBed: 9000 }),
      })
    ).json()) as { beds: { _id: string }[] };

    await fetch(`${base}/api/tenants`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Aarav Patil',
        phone: '9876543210',
        depositAmount: 10000,
        joiningDate: '2026-11-16',
        bedId: roomData.beds[0]._id,
      }),
    });

    // November bill: pro-rata 4500.
    const novGen = (await (
      await fetch(`${base}/api/billing/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          propertyId: property._id,
          month: '2026-11',
          asOf: '2026-11-16',
        }),
      })
    ).json()) as { created: number; bills: { _id: string; rentAmount: number }[] };
    assert(novGen.created === 1, 'November bill generated');
    assert(novGen.bills[0].rentAmount === 4500, 'November bill is pro-rata Rs 4500');
    const novBillId = novGen.bills[0]._id;

    // Generating again must not duplicate.
    const novAgain = (await (
      await fetch(`${base}/api/billing/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          propertyId: property._id,
          month: '2026-11',
          asOf: '2026-11-16',
        }),
      })
    ).json()) as { created: number; skipped: number };
    assert(
      novAgain.created === 0 && novAgain.skipped === 1,
      'regenerating does not duplicate bills',
    );

    // Partial payment of 2000 on the November bill.
    const partialRes = await fetch(`${base}/api/billing/bills/${novBillId}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 2000, mode: 'upi', paidAt: '2026-11-18' }),
    });
    const partial = (await partialRes.json()) as {
      payment: { receiptNumber: string };
      bill: { balance: number; status: string };
    };
    assert(partialRes.status === 201, 'partial payment recorded');
    assert(partial.payment.receiptNumber.startsWith('RCP-'), 'receipt number generated');
    assert(partial.bill.balance === 2500, 'balance after partial payment is Rs 2500');

    // Overpayment must be blocked.
    const overRes = await fetch(`${base}/api/billing/bills/${novBillId}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 99999, mode: 'cash', paidAt: '2026-11-21' }),
    });
    assert(overRes.status === 400, 'payment more than balance blocked');

    // December bill carries the November balance forward.
    const decGen = (await (
      await fetch(`${base}/api/billing/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          propertyId: property._id,
          month: '2026-12',
          asOf: '2026-12-01',
        }),
      })
    ).json()) as {
      bills: { _id: string; rentAmount: number; previousBalance: number }[];
    };
    assert(decGen.bills[0].rentAmount === 9000, 'December full rent Rs 9000');
    assert(
      decGen.bills[0].previousBalance === 2600,
      'previous balance carried forward Rs 2600 (2500 + 100 late fee)',
    );
    const decBillId = decGen.bills[0]._id;

    // On 12 Dec the December bill is overdue with Rs 200 late fee.
    const decList = (await (
      await fetch(
        `${base}/api/billing/bills?propertyId=${property._id}&month=2026-12&asOf=2026-12-12`,
        { headers },
      )
    ).json()) as {
      bills: { lateFee: number; balance: number; status: string; totalPayable: number }[];
      summary: { totalPending: number; overdueCount: number };
    };
    assert(decList.bills[0].lateFee === 200, 'late fee Rs 200 on 12 Dec');
    assert(decList.bills[0].status === 'overdue', 'bill status overdue');
    assert(decList.bills[0].balance === 9200, 'December balance Rs 9200 with late fee');
    assert(
      decList.bills[0].totalPayable === 11800,
      'total payable includes previous balance',
    );
    assert(decList.summary.overdueCount === 1, 'summary counts overdue bills');

    // Pay December in full, then reverse it (owner only, with reason).
    const payRes = await fetch(`${base}/api/billing/bills/${decBillId}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 9200, mode: 'upi', paidAt: '2026-12-12' }),
    });
    const pay = (await payRes.json()) as {
      payment: { _id: string };
      bill: { status: string; balance: number };
    };
    assert(pay.bill.status === 'paid' && pay.bill.balance === 0, 'bill fully paid');

    const reverseRes = await fetch(
      `${base}/api/billing/payments/${pay.payment._id}/reverse`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: 'Wrong amount entered' }),
      },
    );
    const reversed = (await reverseRes.json()) as {
      payment: { status: string };
      bill: { balance: number };
    };
    assert(reversed.payment.status === 'reversed', 'payment reversed with reason');
    assert(reversed.bill.balance > 0, 'balance restored after reversal');

    console.log('ALL BILLING ENGINE TESTS PASSED');
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
