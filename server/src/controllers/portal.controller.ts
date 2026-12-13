import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Tenant } from '../models/Tenant';
import { Allocation } from '../models/Allocation';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { RentBill } from '../models/RentBill';
import { Payment } from '../models/Payment';
import { Complaint } from '../models/Complaint';
import { Notice } from '../models/Notice';
import { MessMenu } from '../models/MessMenu';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { logAudit } from '../utils/audit';
import { sendReceiptPdf } from '../services/receipt';

async function linkedTenant(req: AuthRequest) {
  const tenant = await Tenant.findOne({ userId: req.user?.sub });
  if (!tenant) throw new ApiError(404, 'Tenant profile linked nahi hai');
  return tenant;
}

export const getPortal = asyncHandler(async (req: AuthRequest, res: Response) => {
  const tenant = await linkedTenant(req);
  const [property, allocation, bills, payments, complaints, notices, menu] =
    await Promise.all([
      Property.findById(tenant.propertyId),
      Allocation.findOne({ tenantId: tenant._id, status: 'active' }),
      RentBill.find({ tenantId: tenant._id }).sort({ month: -1 }).limit(6),
      Payment.find({ tenantId: tenant._id, status: 'completed' })
        .sort({ paidAt: -1 })
        .limit(10),
      Complaint.find({ tenantId: tenant._id }).sort({ createdAt: -1 }).limit(10),
      Notice.find({
        ownerId: tenant.ownerId,
        audience: { $in: ['all', 'tenants'] },
        $or: [
          { propertyId: tenant.propertyId },
          { propertyId: { $exists: false } },
          { propertyId: null },
        ],
        $and: [
          {
            $or: [
              { expiresAt: { $exists: false } },
              { expiresAt: null },
              { expiresAt: { $gt: new Date() } },
            ],
          },
        ],
      })
        .sort({ isPinned: -1, createdAt: -1 })
        .limit(5),
      MessMenu.find({ propertyId: tenant.propertyId }),
    ]);

  const room = allocation ? await Room.findById(allocation.roomId) : null;
  const bed = allocation ? await Bed.findById(allocation.bedId) : null;
  const currentBill = bills[0] ?? null;
  const totalPayable = bills.reduce((sum, bill) => sum + bill.balance, 0);

  res.json({
    success: true,
    portal: {
      tenant: {
        name: tenant.name,
        phone: tenant.phone,
        email: tenant.email,
        depositAmount: tenant.depositAmount,
        joiningDate: tenant.joiningDate,
        status: tenant.status,
      },
      property: property
        ? { name: property.name, area: property.area, city: property.city }
        : null,
      room: room ? { roomNumber: room.roomNumber, floor: room.floor } : null,
      bed: bed ? { label: bed.label } : null,
      monthlyRent: allocation?.monthlyRent ?? 0,
      currentBill,
      totalPayable,
      bills,
      payments,
      complaints,
      notices,
      messMenu: menu,
    },
  });
});

export const createPortalComplaint = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const tenant = await linkedTenant(req);
    const data = z
      .object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().max(1000).optional(),
        category: z
          .enum(['plumbing', 'electrical', 'internet', 'food', 'cleaning', 'other'])
          .default('other'),
        priority: z.enum(['low', 'medium', 'high']).default('medium'),
      })
      .parse(req.body);

    const allocation = await Allocation.findOne({
      tenantId: tenant._id,
      status: 'active',
    });
    const complaint = await Complaint.create({
      ownerId: tenant.ownerId,
      propertyId: tenant.propertyId,
      tenantId: tenant._id,
      roomId: allocation?.roomId,
      ...data,
      status: 'open',
    });
    res.status(201).json({
      success: true,
      message: 'Complaint mil gayi, team jald dekhegi',
      complaint,
    });
  },
);

const accountSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email(),
  password: z
    .string()
    .min(8, 'Password kam se kam 8 characters ka ho')
    .regex(/\d/, 'Password me kam se kam 1 number ho'),
});

/** Owner tenant ke liye login banata hai, tenant sirf apna data dekhta hai. */
export const createTenantLogin = asyncHandler(async (req: AuthRequest, res: Response) => {
  const tenant = await Tenant.findOne({
    _id: req.params.id,
    ownerId: effectiveOwnerId(req),
  });
  if (!tenant) throw new ApiError(404, 'Tenant not found');
  if (tenant.userId) throw new ApiError(409, 'Tenant ka login already bana hai');

  const data = accountSchema.parse(req.body);
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) throw new ApiError(409, 'Ye email already use ho raha hai');

  const user = await User.create({
    name: data.name ?? tenant.name,
    email: data.email.toLowerCase(),
    password: await bcrypt.hash(data.password, 12),
    role: 'tenant',
    ownerId: effectiveOwnerId(req),
  });
  tenant.userId = user._id;
  tenant.email = tenant.email ?? user.email;
  await tenant.save();

  await logAudit(req, {
    action: 'tenant.login_created',
    entity: 'Tenant',
    entityId: tenant._id.toString(),
    propertyId: tenant.propertyId.toString(),
    details: `${tenant.name} ke liye tenant login banaya (${user.email})`,
  });

  res.status(201).json({
    success: true,
    message: 'Tenant login ban gaya',
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
});

/** Owner manager account banata hai. */
export const createManager = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = accountSchema.extend({ name: z.string().trim().min(2).max(80) }).parse(req.body);
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) throw new ApiError(409, 'Ye email already use ho raha hai');

  const user = await User.create({
    name: data.name,
    email: data.email.toLowerCase(),
    password: await bcrypt.hash(data.password, 12),
    role: 'manager',
    ownerId: effectiveOwnerId(req),
  });

  await logAudit(req, {
    action: 'manager.created',
    entity: 'User',
    entityId: user._id.toString(),
    details: `Manager account banaya: ${user.name} (${user.email})`,
  });

  res.status(201).json({
    success: true,
    message: 'Manager account ban gaya',
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
});


export const downloadPortalReceipt = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    await sendReceiptPdf(res, req.params.paymentId, {
      tenantUserId: req.user?.sub,
    });
  },
);
