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

    await fetch(`${base}/api/tenants`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Aarav Patil',
        phone: '9876543210',
        depositAmount: 10000,
        joiningDate: '2026-12-01',
        bedId: roomData.beds[0]._id,
      }),
    });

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

    await fetch(`${base}/api/billing/bills/${gen.bills[0]._id}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 9000, mode: 'upi', paidAt: '2026-12-03' }),
    });

    const foodRes = await fetch(`${base}/api/expenses`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        category: 'food',
        amount: 3000,
        date: '2026-12-10',
        note: 'Mess groceries',
      }),
    });
    assert(foodRes.status === 201, 'food expense created');

    const electricityRes = await fetch(`${base}/api/expenses`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        category: 'electricity',
        amount: 1000,
        date: '2026-12-11',
      }),
    });
    const electricity = (await electricityRes.json()) as { expense: { _id: string } };
    assert(electricityRes.status === 201, 'electricity expense created');

    // November expense must not leak into December numbers.
    await fetch(`${base}/api/expenses`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        category: 'staff',
        amount: 5000,
        date: '2026-11-15',
      }),
    });

    const list = (await (
      await fetch(`${base}/api/expenses?propertyId=${property._id}&month=2026-12`, {
        headers,
      })
    ).json()) as {
      expenses: unknown[];
      summary: { total: number; byCategory: Record<string, number> };
    };
    assert(list.expenses.length === 2, 'only December expenses listed');
    assert(list.summary.total === 4000, 'December expense total Rs 4000');
    assert(list.summary.byCategory.food === 3000, 'category summary food Rs 3000');

    const dashboard = (
      (await (
        await fetch(`${base}/api/dashboard?propertyId=${property._id}&month=2026-12`, {
          headers,
        })
      ).json()) as {
        dashboard: {
          occupancy: { occupancyPercent: number; vacantBeds: number };
          billing: { totalCollected: number; totalPending: number };
          expenses: { total: number };
          profit: number;
          monthlyCollection: { month: string; amount: number }[];
          tenants: { active: number };
        };
      }
    ).dashboard;

    assert(dashboard.occupancy.occupancyPercent === 50, 'occupancy 50% (1 of 2 beds)');
    assert(dashboard.occupancy.vacantBeds === 1, '1 vacant bed');
    assert(dashboard.billing.totalCollected === 9000, 'collection Rs 9000');
    assert(dashboard.billing.totalPending === 0, 'pending Rs 0');
    assert(dashboard.expenses.total === 4000, 'dashboard expenses Rs 4000');
    assert(dashboard.profit === 5000, 'profit Rs 5000 = 9000 - 4000');
    assert(dashboard.tenants.active === 1, '1 active tenant');
    assert(
      dashboard.monthlyCollection.find((m) => m.month === '2026-12')?.amount === 9000,
      'monthly collection chart has December Rs 9000',
    );
    assert(dashboard.monthlyCollection.length === 6, 'chart covers last 6 months');

    const deleteRes = await fetch(`${base}/api/expenses/${electricity.expense._id}`, {
      method: 'DELETE',
      headers,
    });
    assert(deleteRes.status === 200, 'expense deleted by owner');

    const after = (
      (await (
        await fetch(`${base}/api/dashboard?propertyId=${property._id}&month=2026-12`, {
          headers,
        })
      ).json()) as { dashboard: { profit: number } }
    ).dashboard;
    assert(after.profit === 6000, 'profit updates to Rs 6000 after delete');

    console.log('ALL EXPENSES + DASHBOARD TESTS PASSED');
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
