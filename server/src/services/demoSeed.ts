import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { Tenant } from '../models/Tenant';
import { Allocation } from '../models/Allocation';
import { RentBill } from '../models/RentBill';
import { Payment } from '../models/Payment';
import { Expense } from '../models/Expense';
import { Complaint } from '../models/Complaint';
import { Notice } from '../models/Notice';
import { MessMenu } from '../models/MessMenu';
import { Notification } from '../models/Notification';
import { AuditLog } from '../models/AuditLog';
import { Settlement } from '../models/Settlement';

export const DEMO_EMAILS = {
  owner: 'owner@staynest.demo',
  manager: 'manager@staynest.demo',
  tenant: 'tenant@staynest.demo',
};
export const DEMO_PASSWORD = 'demo1234';

/**
 * Recruiter demo data. Idempotent: purana demo data saaf karke fresh banta hai.
 * Asli user data ko kabhi touch nahi karta, sirf demo owner ka data.
 */
export async function seedDemoData(): Promise<void> {
  const oldOwner = await User.findOne({ email: DEMO_EMAILS.owner });
  if (oldOwner) {
    const ownerId = oldOwner._id;
    await Promise.all([
      Property.deleteMany({ ownerId }),
      Tenant.deleteMany({ ownerId }),
      Allocation.deleteMany({ ownerId }),
      RentBill.deleteMany({ ownerId }),
      Payment.deleteMany({ ownerId }),
      Expense.deleteMany({ ownerId }),
      Complaint.deleteMany({ ownerId }),
      Notice.deleteMany({ ownerId }),
      Notification.deleteMany({ ownerId }),
      AuditLog.deleteMany({ ownerId }),
      Settlement.deleteMany({ ownerId }),
    ]);
    const propertyIds = await Property.find({ ownerId }).select('_id');
    await Room.deleteMany({ propertyId: { $in: propertyIds } });
    await Bed.deleteMany({ propertyId: { $in: propertyIds } });
    await MessMenu.deleteMany({ propertyId: { $in: propertyIds } });
    await User.deleteMany({
      email: { $in: Object.values(DEMO_EMAILS) },
    });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const owner = await User.create({
    name: 'Demo Owner',
    email: DEMO_EMAILS.owner,
    password: passwordHash,
    role: 'owner',
  });
  await User.create({
    name: 'Demo Manager',
    email: DEMO_EMAILS.manager,
    password: passwordHash,
    role: 'manager',
    ownerId: owner._id,
  });
  const tenantUser = await User.create({
    name: 'Aarav Patil',
    email: DEMO_EMAILS.tenant,
    password: passwordHash,
    role: 'tenant',
    ownerId: owner._id,
  });

  const property = await Property.create({
    ownerId: owner._id,
    name: 'Sunrise PG',
    city: 'Pune',
    area: 'Koregaon Park',
    address: 'Lane 5, Koregaon Park, Pune',
    amenities: ['Wi-Fi', 'Mess', 'Laundry', 'Power backup', 'CCTV'],
    rentDueDay: 5,
    graceDays: 3,
    lateFeePerDay: 50,
    noticePeriodDays: 30,
  });
  await Property.create({
    ownerId: owner._id,
    name: 'Hinjewadi Suites',
    city: 'Pune',
    area: 'Hinjewadi Phase 1',
    amenities: ['Wi-Fi', 'Gym', 'Parking'],
  });

  const roomSpecs = [
    { floor: 1, roomNumber: '101', capacity: 3, rentPerBed: 9000 },
    { floor: 1, roomNumber: '102', capacity: 2, rentPerBed: 11000 },
    { floor: 2, roomNumber: '201', capacity: 4, rentPerBed: 7500 },
    { floor: 2, roomNumber: '202', capacity: 2, rentPerBed: 11000 },
  ];
  const bedsByRoom = new Map<string, InstanceType<typeof Bed>[]>();
  for (const spec of roomSpecs) {
    const room = await Room.create({
      ownerId: owner._id,
      propertyId: property._id,
      ...spec,
    });
    const beds = [];
    for (let i = 0; i < spec.capacity; i += 1) {
      beds.push(
        await Bed.create({
          ownerId: owner._id,
          propertyId: property._id,
          roomId: room._id,
          label: String.fromCharCode(65 + i),
          status: 'vacant',
        }),
      );
    }
    bedsByRoom.set(spec.roomNumber, beds);
  }
  // One bed under maintenance, one stays vacant for the dashboard story.
  const maintenanceBed = bedsByRoom.get('202')![1];
  maintenanceBed.status = 'maintenance';
  await maintenanceBed.save();

  const now = new Date();
  const month = now.toISOString().slice(0, 7);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const dueDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 5));

  const tenantSpecs = [
    { name: 'Aarav Patil', room: '101', bed: 0, userId: tenantUser._id, paid: 'full' },
    { name: 'Sneha Deshmukh', room: '101', bed: 1, paid: 'full' },
    { name: 'Rohan Shinde', room: '101', bed: 2, paid: 'partial' },
    { name: 'Priya Nair', room: '102', bed: 0, paid: 'full' },
    { name: 'Kunal Jadhav', room: '201', bed: 0, paid: 'none' },
    { name: 'Meera Kulkarni', room: '201', bed: 1, paid: 'full' },
    { name: 'Vikram Pawar', room: '202', bed: 0, paid: 'partial' },
  ] as const;

  let receiptCounter = 1;
  for (const [index, spec] of tenantSpecs.entries()) {
    const bed = bedsByRoom.get(spec.room)![spec.bed];
    const room = await Room.findById(bed.roomId);
    const tenant = await Tenant.create({
      ownerId: owner._id,
      propertyId: property._id,
      userId: 'userId' in spec ? spec.userId : undefined,
      name: spec.name,
      phone: `98765432${10 + index}`,
      email:
        spec.name === 'Aarav Patil'
          ? DEMO_EMAILS.tenant
          : `${spec.name.split(' ')[0].toLowerCase()}@example.com`,
      emergencyContactName: 'Family',
      emergencyContactPhone: '9123456780',
      idProofType: 'Aadhaar',
      depositAmount: room!.rentPerBed,
      joiningDate: monthStart,
      status: spec.name === 'Kunal Jadhav' ? 'notice' : 'active',
      noticeDate: spec.name === 'Kunal Jadhav' ? now : undefined,
    });
    const allocation = await Allocation.create({
      ownerId: owner._id,
      tenantId: tenant._id,
      propertyId: property._id,
      roomId: bed.roomId,
      bedId: bed._id,
      monthlyRent: room!.rentPerBed,
      startDate: monthStart,
      status: 'active',
    });
    bed.status = 'occupied';
    await bed.save();

    const rent = room!.rentPerBed;
    const paidAmount =
      spec.paid === 'full' ? rent : spec.paid === 'partial' ? Math.round(rent / 2) : 0;
    const bill = await RentBill.create({
      ownerId: owner._id,
      propertyId: property._id,
      tenantId: tenant._id,
      allocationId: allocation._id,
      month,
      rentAmount: rent,
      previousBalance: 0,
      lateFee: 0,
      totalAmount: rent,
      paidAmount,
      balance: rent - paidAmount,
      dueDate,
      status: paidAmount === rent ? 'paid' : paidAmount > 0 ? 'partial' : 'pending',
    });
    if (paidAmount > 0) {
      await Payment.create({
        ownerId: owner._id,
        propertyId: property._id,
        tenantId: tenant._id,
        billId: bill._id,
        amount: paidAmount,
        mode: index % 2 === 0 ? 'upi' : 'bank',
        paidAt: now,
        receiptNumber: `RCP-DEMO-${receiptCounter}`,
        recordedBy: owner._id,
        status: 'completed',
      });
      receiptCounter += 1;
    }
  }

  await Expense.create([
    {
      ownerId: owner._id,
      propertyId: property._id,
      category: 'food',
      amount: 28000,
      date: now,
      note: 'Monthly mess groceries',
      createdBy: owner._id,
    },
    {
      ownerId: owner._id,
      propertyId: property._id,
      category: 'staff',
      amount: 18000,
      date: now,
      note: 'Cook + housekeeping salary',
      createdBy: owner._id,
    },
    {
      ownerId: owner._id,
      propertyId: property._id,
      category: 'electricity',
      amount: 6400,
      date: now,
      note: 'MSEB bill',
      createdBy: owner._id,
    },
    {
      ownerId: owner._id,
      propertyId: property._id,
      category: 'internet',
      amount: 1499,
      date: now,
      note: 'Broadband',
      createdBy: owner._id,
    },
  ]);

  const demoTenant = await Tenant.findOne({ userId: tenantUser._id });
  await Complaint.create([
    {
      ownerId: owner._id,
      propertyId: property._id,
      tenantId: demoTenant?._id,
      title: 'Bathroom tap leaking',
      description: 'Room 101 bathroom tap se paani tapak raha hai',
      category: 'plumbing',
      priority: 'high',
      status: 'open',
    },
    {
      ownerId: owner._id,
      propertyId: property._id,
      title: 'Wi-Fi slow on second floor',
      category: 'internet',
      priority: 'medium',
      status: 'in_progress',
      assignedToName: 'Demo Manager',
    },
    {
      ownerId: owner._id,
      propertyId: property._id,
      title: 'Room cleaning missed',
      category: 'cleaning',
      priority: 'low',
      status: 'resolved',
      resolvedAt: now,
      resolutionHours: 5,
    },
  ]);

  await Notice.create([
    {
      ownerId: owner._id,
      propertyId: property._id,
      title: 'Rent due date reminder',
      message: 'Har month ki 5 tarikh tak rent jama kar dein. 3 din grace period ke baad late fee lagegi.',
      audience: 'all',
      isPinned: true,
      createdBy: owner._id,
    },
    {
      ownerId: owner._id,
      title: 'Water tank cleaning on Sunday',
      message: 'Sunday subah 9 se 11 baje tak paani band rahega.',
      audience: 'tenants',
      isPinned: false,
      createdBy: owner._id,
    },
  ]);

  const menu = [
    ['Poha + chai', 'Dal, sabzi, roti, rice', 'Paneer sabzi, roti'],
    ['Upma', 'Rajma, rice, salad', 'Mix veg, dal, roti'],
    ['Idli sambar', 'Chole, roti, rice', 'Egg curry / soya sabzi'],
    ['Paratha + curd', 'Dal fry, bhindi, roti', 'Chicken / paneer, rice'],
    ['Sabudana khichdi', 'Pav bhaji', 'Dal, sabzi, roti'],
    ['Misal pav', 'Veg biryani, raita', 'Khichdi, papad'],
    ['Dosa', 'Special thali', 'Soup + light dinner'],
  ];
  for (let day = 0; day < 7; day += 1) {
    await MessMenu.create({
      ownerId: owner._id,
      propertyId: property._id,
      dayOfWeek: day,
      breakfast: menu[day][0],
      lunch: menu[day][1],
      dinner: menu[day][2],
    });
  }

  console.log('Demo data seeded: owner/manager/tenant @staynest.demo / demo1234');
}
