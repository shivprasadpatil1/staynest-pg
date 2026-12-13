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
        body: JSON.stringify({ floor: 3, roomNumber: '301', capacity: 2, rentPerBed: 8000 }),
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
            joiningDate: '2026-12-01',
            bedId: roomData.beds[0]._id,
          }),
        })
      ).json()) as { tenant: { _id: string } }
    ).tenant;

    const complaintRes = await fetch(`${base}/api/community/complaints`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        tenantId: tenant._id,
        title: 'Water leakage in bathroom',
        category: 'plumbing',
        priority: 'high',
      }),
    });
    const complaint = (
      (await complaintRes.json()) as {
        complaint: { _id: string; status: string; roomId?: string };
      }
    ).complaint;
    assert(complaintRes.status === 201, 'complaint created');
    assert(complaint.status === 'open', 'complaint starts open');
    assert(Boolean(complaint.roomId), 'room auto-filled from tenant allocation');

    const assignRes = await fetch(
      `${base}/api/community/complaints/${complaint._id}/assign-me`,
      { method: 'POST', headers, body: JSON.stringify({}) },
    );
    const assigned = (await assignRes.json()) as {
      complaint: { status: string; assignedToName?: string };
    };
    assert(assigned.complaint.status === 'in_progress', 'assign moves to in progress');
    assert(assigned.complaint.assignedToName === 'Test Owner', 'assignee name saved');

    const commentRes = await fetch(
      `${base}/api/community/complaints/${complaint._id}/comments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: 'Plumber kal subah aayega' }),
      },
    );
    assert(commentRes.status === 201, 'comment added');

    const resolveRes = await fetch(
      `${base}/api/community/complaints/${complaint._id}/status`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: 'resolved' }),
      },
    );
    const resolved = (await resolveRes.json()) as {
      complaint: { status: string; resolutionHours: number | null };
    };
    assert(resolved.complaint.status === 'resolved', 'complaint resolved');
    assert(
      resolved.complaint.resolutionHours !== null,
      'resolution time recorded',
    );

    const list = (await (
      await fetch(`${base}/api/community/complaints?propertyId=${property._id}`, {
        headers,
      })
    ).json()) as {
      complaints: { tenantName?: string; roomNumber?: string; comments: unknown[] }[];
      summary: { open: number; resolved: number };
    };
    assert(list.complaints[0].tenantName === 'Aarav Patil', 'list shows tenant name');
    assert(list.complaints[0].roomNumber === '301', 'list shows room number');
    assert(list.complaints[0].comments.length === 1, 'comment visible in list');
    assert(list.summary.resolved === 1 && list.summary.open === 0, 'summary counts');

    // Notices: pinned property notice + all-properties notice + expired notice.
    await fetch(`${base}/api/community/notices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        title: 'Water tank cleaning',
        message: 'Kal 10 se 12 paani band rahega',
        isPinned: true,
      }),
    });
    await fetch(`${base}/api/community/notices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Rent due date reminder',
        message: 'Har month ki 5 tarikh tak rent bhar dein',
      }),
    });
    await fetch(`${base}/api/community/notices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        title: 'Old notice',
        message: 'Ye expire ho chuka hai',
        expiresAt: '2020-01-01',
      }),
    });

    const notices = (await (
      await fetch(`${base}/api/community/notices?propertyId=${property._id}`, {
        headers,
      })
    ).json()) as { notices: { title: string; isPinned: boolean }[] };
    assert(notices.notices.length === 2, 'expired notice hidden');
    assert(notices.notices[0].isPinned, 'pinned notice comes first');
    assert(
      notices.notices.some((n) => n.title === 'Rent due date reminder'),
      'all-properties notice visible',
    );

    // Mess menu upsert for Monday, then read the full week.
    const menuRes = await fetch(`${base}/api/community/mess-menu`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        menu: [
          {
            dayOfWeek: 1,
            breakfast: 'Poha, chai',
            lunch: 'Dal, sabzi, roti, rice',
            dinner: 'Paneer, roti, jeera rice',
          },
        ],
      }),
    });
    assert(menuRes.status === 200, 'mess menu saved');

    const menu = (await (
      await fetch(`${base}/api/community/mess-menu?propertyId=${property._id}`, {
        headers,
      })
    ).json()) as { menu: { dayOfWeek: number; dinner: string }[] };
    assert(menu.menu.length === 7, 'full week menu returned');
    assert(
      menu.menu.find((d) => d.dayOfWeek === 1)?.dinner === 'Paneer, roti, jeera rice',
      'Monday dinner saved correctly',
    );

    // Updating the same day must update, not duplicate.
    await fetch(`${base}/api/community/mess-menu`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        propertyId: property._id,
        menu: [
          { dayOfWeek: 1, breakfast: 'Upma', lunch: 'Rajma rice', dinner: 'Khichdi' },
        ],
      }),
    });
    const menuAfter = (await (
      await fetch(`${base}/api/community/mess-menu?propertyId=${property._id}`, {
        headers,
      })
    ).json()) as { menu: { dayOfWeek: number; dinner: string }[] };
    assert(
      menuAfter.menu.find((d) => d.dayOfWeek === 1)?.dinner === 'Khichdi',
      'menu update overwrites same day',
    );

    console.log('ALL COMPLAINTS + NOTICES TESTS PASSED');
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
