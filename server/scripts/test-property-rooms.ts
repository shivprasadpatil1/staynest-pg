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
    assert(registerRes.status === 201, 'owner register');
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${register.accessToken}`,
    };

    const propertyRes = await fetch(`${base}/api/properties`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Sunrise PG',
        city: 'Pune',
        area: 'Koregaon Park',
        amenities: ['Wi-Fi', 'Food'],
      }),
    });
    const propertyData = (await propertyRes.json()) as {
      property: { _id: string; rentDueDay: number; lateFeePerDay: number };
    };
    assert(propertyRes.status === 201, 'property created');
    assert(propertyData.property.rentDueDay === 5, 'default rent due day is 5');
    assert(propertyData.property.lateFeePerDay === 50, 'default late fee is Rs 50/day');
    const propertyId = propertyData.property._id;

    const roomRes = await fetch(`${base}/api/properties/${propertyId}/rooms`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ floor: 1, roomNumber: '101', capacity: 3, rentPerBed: 7500 }),
    });
    const roomData = (await roomRes.json()) as {
      beds: { _id: string; label: string; status: string }[];
    };
    assert(roomRes.status === 201, 'room created');
    assert(roomData.beds.length === 3, '3 beds auto-created for 3 sharing');
    assert(
      roomData.beds.map((bed) => bed.label).join(',') === 'A,B,C',
      'bed labels are A, B, C',
    );

    const duplicateRes = await fetch(`${base}/api/properties/${propertyId}/rooms`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ floor: 1, roomNumber: '101', capacity: 2, rentPerBed: 9000 }),
    });
    assert(duplicateRes.status === 409, 'duplicate room number blocked');

    const bedRes = await fetch(`${base}/api/beds/${roomData.beds[2]._id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'maintenance' }),
    });
    assert(bedRes.status === 200, 'bed marked maintenance');

    const occupiedRes = await fetch(`${base}/api/beds/${roomData.beds[0]._id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'occupied' }),
    });
    assert(occupiedRes.status === 400, 'manual occupied status blocked');

    const listRes = await fetch(`${base}/api/properties`, { headers });
    const list = (await listRes.json()) as {
      properties: { stats: { totalBeds: number; vacantBeds: number } }[];
    };
    assert(list.properties[0].stats.totalBeds === 3, 'property stats total beds');
    assert(list.properties[0].stats.vacantBeds === 2, 'property stats vacant beds');

    console.log('ALL PROPERTY + ROOMS TESTS PASSED');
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
