import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app';
import { seedDemoData, DEMO_EMAILS, DEMO_PASSWORD } from '../src/services/demoSeed';
import { Payment } from '../src/models/Payment';
import { Tenant } from '../src/models/Tenant';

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

  const login = async (email: string) =>
    (
      (await (
        await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: DEMO_PASSWORD }),
        })
      ).json()) as { accessToken: string }
    ).accessToken;

  try {
    await seedDemoData();
    const ownerToken = await login(DEMO_EMAILS.owner);
    const tenantToken = await login(DEMO_EMAILS.tenant);

    const demoTenant = await Tenant.findOne({ email: DEMO_EMAILS.tenant });
    const ownPayment = await Payment.findOne({ tenantId: demoTenant!._id });
    const otherPayment = await Payment.findOne({
      tenantId: { $ne: demoTenant!._id },
    });

    // Owner receipt PDF.
    const ownerRes = await fetch(
      `${base}/api/billing/payments/${ownPayment!._id}/receipt`,
      { headers: { Authorization: `Bearer ${ownerToken}` } },
    );
    const ownerPdf = Buffer.from(await ownerRes.arrayBuffer());
    assert(ownerRes.status === 200, 'owner can download receipt');
    assert(ownerPdf.subarray(0, 4).toString() === '%PDF', 'receipt is valid PDF');
    assert(ownerPdf.length > 1000, 'receipt PDF has content');
    assert(
      (ownerRes.headers.get('content-disposition') ?? '').includes(
        ownPayment!.receiptNumber,
      ),
      'receipt filename has receipt number',
    );

    // Tenant apni receipt download kar sakta hai.
    const tenantRes = await fetch(
      `${base}/api/portal/payments/${ownPayment!._id}/receipt`,
      { headers: { Authorization: `Bearer ${tenantToken}` } },
    );
    assert(tenantRes.status === 200, 'tenant can download own receipt');

    // Tenant dusre ki receipt nahi le sakta.
    const otherRes = await fetch(
      `${base}/api/portal/payments/${otherPayment!._id}/receipt`,
      { headers: { Authorization: `Bearer ${tenantToken}` } },
    );
    assert(otherRes.status === 403, 'tenant cannot download other tenant receipt');

    // Bina login receipt nahi milti.
    const anonRes = await fetch(
      `${base}/api/billing/payments/${ownPayment!._id}/receipt`,
    );
    assert(anonRes.status === 401, 'receipt requires login');

    // Swagger docs.
    const specRes = await fetch(`${base}/api/openapi.json`);
    const spec = (await specRes.json()) as {
      openapi: string;
      info: { title: string };
      paths: Record<string, unknown>;
    };
    assert(specRes.status === 200, 'OpenAPI JSON available');
    assert(spec.openapi.startsWith('3.'), 'OpenAPI 3 spec');
    assert(Object.keys(spec.paths).length >= 30, '30+ API paths documented');
    assert(
      '/api/billing/generate' in spec.paths && '/api/portal/me' in spec.paths,
      'billing and portal endpoints documented',
    );

    const docsRes = await fetch(`${base}/api/docs/`);
    const docsHtml = await docsRes.text();
    assert(docsRes.status === 200, 'Swagger UI loads');
    assert(docsHtml.toLowerCase().includes('swagger'), 'Swagger UI page content');

    console.log('ALL RECEIPT + SWAGGER TESTS PASSED');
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
