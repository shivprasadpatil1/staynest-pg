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
      ).json()) as {
        property: {
          _id: string;
          reminderSettings: { beforeDue: boolean; onDue: boolean; overdue: boolean };
        };
      }
    ).property;
    assert(
      property.reminderSettings.beforeDue &&
        property.reminderSettings.onDue &&
        property.reminderSettings.overdue,
      'reminder settings default ON',
    );

    // Change rent rules: due date 10th, grace 5 days, late fee Rs 100/day.
    const settingsRes = await fetch(`${base}/api/properties/${property._id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        rentDueDay: 10,
        graceDays: 5,
        lateFeePerDay: 100,
        reminderSettings: { beforeDue: true, onDue: false, overdue: true },
      }),
    });
    const updated = (await settingsRes.json()) as {
      property: {
        rentDueDay: number;
        graceDays: number;
        lateFeePerDay: number;
        reminderSettings: { onDue: boolean };
      };
    };
    assert(updated.property.rentDueDay === 10, 'due date changed to 10th');
    assert(updated.property.graceDays === 5, 'grace period changed to 5 days');
    assert(updated.property.lateFeePerDay === 100, 'late fee changed to Rs 100/day');
    assert(updated.property.reminderSettings.onDue === false, 'reminder toggle saved');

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

    // Bill generated with NEW rules: due 10 Dec, grace till 15 Dec.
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
    ).json()) as { bills: { _id: string; dueDate: string }[] };
    assert(
      gen.bills[0].dueDate.startsWith('2026-12-10'),
      'new bill uses new due date 10 Dec',
    );

    // On 17 Dec: 2 days after grace, late fee 2 x 100 = 200.
    const bills = (await (
      await fetch(
        `${base}/api/billing/bills?propertyId=${property._id}&month=2026-12&asOf=2026-12-17`,
        { headers },
      )
    ).json()) as { bills: { lateFee: number; status: string }[] };
    assert(bills.bills[0].lateFee === 200, 'late fee uses new Rs 100/day rule');
    assert(bills.bills[0].status === 'overdue', 'bill overdue after new grace period');

    // Reports: JSON, CSV and PDF.
    const collection = (await (
      await fetch(
        `${base}/api/reports/collection?propertyId=${property._id}&month=2026-12`,
        { headers },
      )
    ).json()) as {
      report: { rows: unknown[][]; summary: { totalPending: number } };
    };
    assert(collection.report.rows.length === 1, 'collection report has 1 row');
    assert(collection.report.summary.totalPending === 9200, 'pending Rs 9200 in report');

    const csvRes = await fetch(
      `${base}/api/reports/collection?propertyId=${property._id}&month=2026-12&format=csv`,
      { headers },
    );
    const csv = await csvRes.text();
    assert(csvRes.status === 200, 'CSV report downloads');
    assert(csv.includes('Tenant,Room,Bed'), 'CSV has header row');
    assert(csv.includes('Aarav Patil'), 'CSV has tenant row');
    assert(
      (csvRes.headers.get('content-disposition') ?? '').includes('.csv'),
      'CSV filename set',
    );

    const pdfRes = await fetch(
      `${base}/api/reports/occupancy?propertyId=${property._id}&month=2026-12&format=pdf`,
      { headers },
    );
    const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfRes.status === 200, 'PDF report downloads');
    assert(pdfBuffer.subarray(0, 4).toString() === '%PDF', 'PDF file is valid');
    assert(pdfBuffer.length > 1000, 'PDF has real content');

    const pending = (await (
      await fetch(
        `${base}/api/reports/pending-dues?propertyId=${property._id}&month=2026-12`,
        { headers },
      )
    ).json()) as { report: { rows: unknown[][] } };
    assert(pending.report.rows.length === 1, 'pending dues report lists overdue tenant');

    const tenantsReport = (await (
      await fetch(`${base}/api/reports/tenants?propertyId=${property._id}&month=2026-12`, {
        headers,
      })
    ).json()) as { report: { summary: { activeTenants: number } } };
    assert(tenantsReport.report.summary.activeTenants === 1, 'tenant report counts');

    console.log('ALL REPORTS + SETTINGS TESTS PASSED');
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
