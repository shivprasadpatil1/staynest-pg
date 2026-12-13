import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`PASS: ${message}`);
}

async function main() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const server = app.listen(0);
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  const base = `http://127.0.0.1:${address.port}`;

  try {
    const register = (await (
      await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test Owner',
          email: 'owner@test.com',
          password: 'test1234',
        }),
      })
    ).json()) as { accessToken: string };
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
        body: JSON.stringify({ floor: 1, roomNumber: '101', capacity: 2, rentPerBed: 9000 }),
      })
    ).json()) as { beds: { _id: string }[] };

    const tenant = (
      (await (
        await fetch(`${base}/api/tenants`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: 'Aarav Patil',
            phone: '9876543210',
            email: 'aarav@test.com',
            depositAmount: 10000,
            joiningDate: '2026-12-01',
            bedId: roomData.beds[0]._id,
          }),
        })
      ).json()) as { tenant: { _id: string } }
    ).tenant;

    const gen = (await (
      await fetch(`${base}/api/billing/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          propertyId: property._id,
          month: '2026-12',
          asOf: '2026-12-01',
        }),
      })
    ).json()) as { bills: { _id: string }[] };
    const billId = gen.bills[0]._id;

    // Reminder 3 days before due date (due 5 Dec, run on 2 Dec).
    const run1 = (await (
      await fetch(`${base}/api/operations/reminders/run`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ asOf: '2026-12-02' }),
      })
    ).json()) as { result: { created: number; queued: number; sent: number } };
    assert(run1.result.created === 1, 'before-due reminder created');
    assert(
      run1.result.queued === 1 && run1.result.sent === 0,
      'without SMTP reminder stays queued, not fake-sent',
    );

    // Same day again: dedupe blocks duplicate.
    const run2 = (await (
      await fetch(`${base}/api/operations/reminders/run`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ asOf: '2026-12-02' }),
      })
    ).json()) as { result: { created: number; duplicates: number } };
    assert(run2.result.created === 0 && run2.result.duplicates === 1, 'duplicate reminder blocked');

    // Due date and overdue reminders.
    const run3 = (await (
      await fetch(`${base}/api/operations/reminders/run`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ asOf: '2026-12-05' }),
      })
    ).json()) as { result: { created: number } };
    assert(run3.result.created === 1, 'on-due reminder created');

    const run4 = (await (
      await fetch(`${base}/api/operations/reminders/run`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ asOf: '2026-12-10' }),
      })
    ).json()) as { result: { created: number } };
    assert(run4.result.created === 1, 'overdue reminder created after grace');

    const notifications = (await (
      await fetch(`${base}/api/operations/notifications`, { headers })
    ).json()) as { notifications: { type: string; tenantName?: string }[] };
    assert(notifications.notifications.length === 3, '3 reminders in notification list');
    assert(
      notifications.notifications.every((n) => n.tenantName === 'Aarav Patil'),
      'notifications show tenant name',
    );

    // Partial payment creates audit log.
    await fetch(`${base}/api/billing/bills/${billId}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 2000, mode: 'upi' }),
    });

    // Move out, then settlement.
    await fetch(`${base}/api/tenants/${tenant._id}/move-out`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });

    const preview = (await (
      await fetch(`${base}/api/operations/tenants/${tenant._id}/settlement`, { headers })
    ).json()) as {
      preview: { depositAmount: number; pendingRent: number };
      settlement: unknown;
    };
    assert(preview.preview.depositAmount === 10000, 'settlement preview deposit');
    assert(preview.preview.pendingRent > 0, 'settlement preview pending rent');
    assert(preview.settlement === null, 'no settlement before completion');

    const damage = 1000;
    const expectedRefund = Math.max(
      preview.preview.depositAmount - preview.preview.pendingRent - damage,
      0,
    );
    const settleRes = await fetch(
      `${base}/api/operations/tenants/${tenant._id}/settlement`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ damageCharges: damage, otherCharges: 0 }),
      },
    );
    const settled = (await settleRes.json()) as {
      settlement: { refundAmount: number; totalDeductions: number };
    };
    assert(settleRes.status === 201, 'settlement completed');
    assert(
      settled.settlement.refundAmount === expectedRefund,
      `refund Rs ${expectedRefund} calculated correctly`,
    );

    // Deposit cleared the pending bill.
    const bills = (await (
      await fetch(`${base}/api/billing/bills?propertyId=${property._id}&month=2026-12`, {
        headers,
      })
    ).json()) as { bills: { balance: number; status: string }[] };
    assert(bills.bills[0].balance === 0, 'deposit adjustment cleared pending bill');
    assert(bills.bills[0].status === 'paid', 'bill marked paid after settlement');

    // Duplicate settlement blocked.
    const dupRes = await fetch(`${base}/api/operations/tenants/${tenant._id}/settlement`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ damageCharges: 0 }),
    });
    assert(dupRes.status === 409, 'duplicate settlement blocked');

    // Audit log has payment, move-out and settlement entries.
    const audit = (await (
      await fetch(`${base}/api/operations/audit-logs?propertyId=${property._id}`, {
        headers,
      })
    ).json()) as { logs: { action: string; actorName: string }[] };
    const actions = audit.logs.map((log) => log.action);
    assert(actions.includes('payment.recorded'), 'audit: payment recorded');
    assert(actions.includes('tenant.moved_out'), 'audit: tenant moved out');
    assert(actions.includes('settlement.completed'), 'audit: settlement completed');
    assert(
      audit.logs.every((log) => log.actorName === 'Test Owner'),
      'audit shows who did it',
    );

    console.log('ALL OPERATIONS TESTS PASSED');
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
