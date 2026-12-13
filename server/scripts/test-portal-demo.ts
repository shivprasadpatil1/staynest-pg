import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app';
import { seedDemoData, DEMO_EMAILS, DEMO_PASSWORD } from '../src/services/demoSeed';
import { User } from '../src/models/User';
import { Tenant } from '../src/models/Tenant';
import { Property } from '../src/models/Property';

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

  const login = async (email: string) => {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: DEMO_PASSWORD }),
    });
    return { res, data: (await res.json()) as { accessToken: string; user: { role: string } } };
  };

  try {
    await seedDemoData();
    await seedDemoData(); // idempotent: dusri baar bhi duplicate nahi
    assert((await User.countDocuments({ email: DEMO_EMAILS.owner })) === 1, 'demo seed idempotent');
    assert((await Tenant.countDocuments()) === 7, 'demo has 7 tenants');
    assert((await Property.countDocuments()) === 2, 'demo has 2 properties');

    const owner = await login(DEMO_EMAILS.owner);
    assert(owner.res.status === 200 && owner.data.user.role === 'owner', 'demo owner login');
    const manager = await login(DEMO_EMAILS.manager);
    assert(manager.res.status === 200 && manager.data.user.role === 'manager', 'demo manager login');
    const tenantLogin = await login(DEMO_EMAILS.tenant);
    assert(
      tenantLogin.res.status === 200 && tenantLogin.data.user.role === 'tenant',
      'demo tenant login',
    );

    const tenantHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tenantLogin.data.accessToken}`,
    };
    const portal = (await (
      await fetch(`${base}/api/portal/me`, { headers: tenantHeaders })
    ).json()) as {
      portal: {
        tenant: { name: string };
        room: { roomNumber: string };
        monthlyRent: number;
        totalPayable: number;
        payments: unknown[];
        notices: unknown[];
        messMenu: unknown[];
      };
    };
    assert(portal.portal.tenant.name === 'Aarav Patil', 'portal shows own profile');
    assert(portal.portal.room.roomNumber === '101', 'portal shows own room');
    assert(portal.portal.monthlyRent === 9000, 'portal shows own rent');
    assert(portal.portal.totalPayable === 0, 'demo tenant rent fully paid');
    assert(portal.portal.payments.length === 1, 'portal payment history');
    assert(portal.portal.notices.length === 2, 'portal notices visible');
    assert(portal.portal.messMenu.length === 7, 'portal weekly mess menu');

    // Tenant owner data nahi dekh sakta.
    const forbidden = await fetch(`${base}/api/properties`, { headers: tenantHeaders });
    assert(forbidden.status === 403, 'tenant cannot access owner property list');

    // Tenant apni complaint bana sakta hai.
    const complaintRes = await fetch(`${base}/api/portal/complaints`, {
      method: 'POST',
      headers: tenantHeaders,
      body: JSON.stringify({
        title: 'Fan noise in room',
        category: 'electrical',
        priority: 'low',
      }),
    });
    assert(complaintRes.status === 201, 'tenant can raise complaint');

    // Owner manager + tenant login bana sakta hai.
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${owner.data.accessToken}`,
    };
    const managerRes = await fetch(`${base}/api/portal/managers`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        name: 'New Manager',
        email: 'newmanager@test.com',
        password: 'manager123',
      }),
    });
    assert(managerRes.status === 201, 'owner can create manager');

    const tenantWithoutLogin = await Tenant.findOne({ userId: { $exists: false } });
    const loginRes = await fetch(
      `${base}/api/portal/tenants/${tenantWithoutLogin!._id}/login`,
      {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ email: 'tenant2@test.com', password: 'tenant123' }),
      },
    );
    assert(loginRes.status === 201, 'owner can create tenant login');

    const dupRes = await fetch(
      `${base}/api/portal/tenants/${tenantWithoutLogin!._id}/login`,
      {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ email: 'tenant3@test.com', password: 'tenant123' }),
      },
    );
    assert(dupRes.status === 409, 'duplicate tenant login blocked');

    console.log('ALL PORTAL + DEMO TESTS PASSED');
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
