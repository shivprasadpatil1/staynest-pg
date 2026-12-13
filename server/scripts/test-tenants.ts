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

    const propertyRes = await fetch(`${base}/api/properties`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Sunrise PG', city: 'Pune', area: 'Koregaon Park' }),
    });
    const property = ((await propertyRes.json()) as { property: { _id: string } })
      .property;

    const roomRes = await fetch(`${base}/api/properties/${property._id}/rooms`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ floor: 2, roomNumber: '204', capacity: 3, rentPerBed: 8500 }),
    });
    const roomData = (await roomRes.json()) as {
      beds: { _id: string; label: string }[];
    };
    const [bedA, bedB, bedC] = roomData.beds;

    // Bed C under maintenance — allocation must be blocked.
    await fetch(`${base}/api/beds/${bedC._id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'maintenance' }),
    });

    const tenantRes = await fetch(`${base}/api/tenants`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Aarav Patil',
        phone: '9876543210',
        depositAmount: 10000,
        joiningDate: '2026-12-01',
        bedId: bedA._id,
      }),
    });
    const tenantData = (await tenantRes.json()) as {
      tenant: { _id: string; status: string };
      allocation: { monthlyRent: number };
      bed: { status: string };
    };
    assert(tenantRes.status === 201, 'tenant created with bed allocation');
    assert(tenantData.allocation.monthlyRent === 8500, 'rent taken from room rent');
    assert(tenantData.bed.status === 'occupied', 'bed became occupied');
    const tenantId = tenantData.tenant._id;

    const doubleRes = await fetch(`${base}/api/tenants`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Second Tenant',
        phone: '9876543211',
        joiningDate: '2026-12-02',
        bedId: bedA._id,
      }),
    });
    assert(doubleRes.status === 409, 'occupied bed cannot be allocated again');

    const maintenanceRes = await fetch(`${base}/api/tenants`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Third Tenant',
        phone: '9876543212',
        joiningDate: '2026-12-02',
        bedId: bedC._id,
      }),
    });
    assert(maintenanceRes.status === 409, 'maintenance bed cannot be allocated');

    const listRes = await fetch(`${base}/api/tenants?propertyId=${property._id}`, {
      headers,
    });
    const list = (await listRes.json()) as {
      tenants: { currentAllocation: { roomNumber: string; bedLabel: string } }[];
    };
    assert(list.tenants.length === 1, 'failed allocations did not create tenants');
    assert(
      list.tenants[0].currentAllocation.roomNumber === '204' &&
        list.tenants[0].currentAllocation.bedLabel === 'A',
      'tenant list shows room and bed',
    );

    const noticeRes = await fetch(`${base}/api/tenants/${tenantId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'notice' }),
    });
    const notice = (await noticeRes.json()) as { tenant: { status: string } };
    assert(notice.tenant.status === 'notice', 'tenant marked on notice');

    const transferRes = await fetch(`${base}/api/tenants/${tenantId}/transfer`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ newBedId: bedB._id, transferDate: '2026-12-10' }),
    });
    assert(transferRes.status === 200, 'tenant transferred to Bed B');

    const roomsRes = await fetch(`${base}/api/properties/${property._id}/rooms`, {
      headers,
    });
    const rooms = (await roomsRes.json()) as {
      rooms: { beds: { label: string; status: string }[] }[];
    };
    const bedStatus = Object.fromEntries(
      rooms.rooms[0].beds.map((bed) => [bed.label, bed.status]),
    );
    assert(bedStatus.A === 'vacant', 'old bed vacant after transfer');
    assert(bedStatus.B === 'occupied', 'new bed occupied after transfer');

    const moveOutRes = await fetch(`${base}/api/tenants/${tenantId}/move-out`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ moveOutDate: '2026-12-31' }),
    });
    const moveOut = (await moveOutRes.json()) as {
      tenant: { status: string };
      settlement: { depositAmount: number };
    };
    assert(moveOut.tenant.status === 'left', 'tenant status left after move-out');
    assert(moveOut.settlement.depositAmount === 10000, 'deposit kept for settlement');

    const roomsAfterRes = await fetch(`${base}/api/properties/${property._id}/rooms`, {
      headers,
    });
    const roomsAfter = (await roomsAfterRes.json()) as {
      rooms: { beds: { label: string; status: string }[] }[];
    };
    const afterStatus = Object.fromEntries(
      roomsAfter.rooms[0].beds.map((bed) => [bed.label, bed.status]),
    );
    assert(afterStatus.B === 'vacant', 'bed vacant after move-out');

    const transferLeftRes = await fetch(`${base}/api/tenants/${tenantId}/transfer`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ newBedId: bedA._id }),
    });
    assert(transferLeftRes.status === 400, 'left tenant cannot be transferred');

    const detailRes = await fetch(`${base}/api/tenants/${tenantId}`, { headers });
    const detail = (await detailRes.json()) as {
      history: { endReason?: string }[];
    };
    assert(detail.history.length === 2, 'allocation history has 2 records');
    assert(
      detail.history.some((h) => h.endReason === 'transfer') &&
        detail.history.some((h) => h.endReason === 'move-out'),
      'history records transfer and move-out',
    );

    console.log('ALL TENANT + ALLOCATION TESTS PASSED');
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
