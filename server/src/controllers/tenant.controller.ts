import type { Response } from 'express';
import { z } from 'zod';
import { Tenant } from '../models/Tenant';
import { Allocation } from '../models/Allocation';
import { Bed } from '../models/Bed';
import { Room } from '../models/Room';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { logAudit } from '../utils/audit';

const indianMobile = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');

const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Tenant name is required').max(80),
  phone: indianMobile,
  email: z.string().trim().email().optional().or(z.literal('')),
  emergencyName: z.string().trim().max(80).optional(),
  emergencyPhone: indianMobile.optional().or(z.literal('')),
  idProofType: z.string().trim().optional(),
  idProofNumber: z.string().trim().optional(),
  depositAmount: z.number().min(0).max(1000000).default(0),
  // Past dates are allowed: existing tenants are often added to the system
  // after they have already been living in the PG. A short future window
  // covers advance bookings.
  joiningDate: z.coerce
    .date()
    .refine(
      (date) => date.getTime() >= Date.now() - 5 * 365 * 24 * 60 * 60 * 1000,
      'Joining date cannot be more than 5 years in the past',
    )
    .refine(
      (date) => date.getTime() <= Date.now() + 30 * 24 * 60 * 60 * 1000,
      'Joining date cannot be more than 30 days in the future',
    ),
  bedId: z.string().min(1, 'Bed selection is required'),
  monthlyRent: z.number().positive().max(1000000).optional(),
  notes: z.string().trim().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: indianMobile.optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  emergencyName: z.string().trim().optional(),
  emergencyPhone: indianMobile.optional().or(z.literal('')),
  depositAmount: z.number().min(0).max(1000000).optional(),
  notes: z.string().trim().optional(),
  status: z.enum(['active', 'notice']).optional(),
  expectedLeaveDate: z.coerce.date().optional(),
});

/**
 * Atomically claims a vacant bed. Two requests for the same bed cannot
 * both succeed — only the first update matches status 'vacant'.
 */
async function claimBed(ownerId: string, bedId: string) {
  const bed = await Bed.findOneAndUpdate(
    { _id: bedId, ownerId, status: 'vacant' },
    { $set: { status: 'occupied' } },
    { new: true },
  );
  if (!bed) {
    const existing = await Bed.findOne({ _id: bedId, ownerId });
    if (!existing) throw new ApiError(404, 'Bed not found');
    throw new ApiError(
      409,
      existing.status === 'occupied'
        ? 'This bed is already occupied'
        : 'This bed is under maintenance',
    );
  }
  return bed;
}

async function releaseBed(bedId: unknown) {
  await Bed.findByIdAndUpdate(bedId, {
    $set: { status: 'vacant' },
    $unset: { tenantId: 1 },
  });
}

async function findOwnedTenant(req: AuthRequest, id: string) {
  const tenant = await Tenant.findOne({ _id: id, ownerId: effectiveOwnerId(req) });
  if (!tenant) throw new ApiError(404, 'Tenant not found');
  return tenant;
}

export const createTenant = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = createTenantSchema.parse(req.body);
  const ownerId = effectiveOwnerId(req);
  const bed = await claimBed(ownerId, data.bedId);

  try {
    const room = await Room.findById(bed.roomId);
    if (!room) throw new ApiError(404, 'Room not found');

    const tenant = await Tenant.create({
      ownerId,
      propertyId: bed.propertyId,
      name: data.name,
      phone: data.phone,
      email: data.email || undefined,
      emergencyName: data.emergencyName,
      emergencyPhone: data.emergencyPhone,
      idProofType: data.idProofType,
      idProofNumber: data.idProofNumber,
      depositAmount: data.depositAmount,
      joiningDate: data.joiningDate,
      notes: data.notes,
      status: 'active',
    });

    const allocation = await Allocation.create({
      ownerId,
      propertyId: bed.propertyId,
      roomId: bed.roomId,
      bedId: bed._id,
      tenantId: tenant._id,
      monthlyRent: data.monthlyRent ?? room.rentPerBed,
      startDate: data.joiningDate,
      status: 'active',
    });

    bed.tenantId = tenant._id;
    await bed.save();

    res.status(201).json({
      success: true,
      tenant,
      allocation,
      room: { _id: room._id, roomNumber: room.roomNumber, floor: room.floor },
      bed: { _id: bed._id, label: bed.label, status: bed.status },
    });
  } catch (error) {
    await releaseBed(bed._id);
    throw error;
  }
});

export const listTenants = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ownerId = effectiveOwnerId(req);
  const { propertyId, status, search } = req.query;

  const filter: Record<string, unknown> = { ownerId };
  if (typeof propertyId === 'string' && propertyId) filter.propertyId = propertyId;
  if (typeof status === 'string' && status) filter.status = status;
  if (typeof search === 'string' && search.trim()) {
    filter.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { phone: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const tenants = await Tenant.find(filter).sort({ createdAt: -1 });
  const allocations = await Allocation.find({
    ownerId,
    tenantId: { $in: tenants.map((t) => t._id) },
    status: 'active',
  });
  const rooms = await Room.find({
    _id: { $in: allocations.map((a) => a.roomId) },
  });
  const beds = await Bed.find({ _id: { $in: allocations.map((a) => a.bedId) } });

  const allocationByTenant = new Map(allocations.map((a) => [a.tenantId.toString(), a]));
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const bedById = new Map(beds.map((b) => [b._id.toString(), b]));

  const result = tenants.map((tenant) => {
    const allocation = allocationByTenant.get(tenant._id.toString());
    const room = allocation ? roomById.get(allocation.roomId.toString()) : undefined;
    const bed = allocation ? bedById.get(allocation.bedId.toString()) : undefined;
    return {
      ...tenant.toObject(),
      currentAllocation: allocation
        ? {
            _id: allocation._id,
            monthlyRent: allocation.monthlyRent,
            startDate: allocation.startDate,
            roomNumber: room?.roomNumber,
            floor: room?.floor,
            bedLabel: bed?.label,
            bedId: allocation.bedId,
          }
        : null,
    };
  });

  res.json({ success: true, tenants: result });
});

export const getTenant = asyncHandler(async (req: AuthRequest, res: Response) => {
  const tenant = await findOwnedTenant(req, req.params.id);
  const history = await Allocation.find({ tenantId: tenant._id }).sort({ startDate: -1 });
  const rooms = await Room.find({ _id: { $in: history.map((a) => a.roomId) } });
  const beds = await Bed.find({ _id: { $in: history.map((a) => a.bedId) } });
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const bedById = new Map(beds.map((b) => [b._id.toString(), b]));

  res.json({
    success: true,
    tenant,
    history: history.map((allocation) => ({
      ...allocation.toObject(),
      roomNumber: roomById.get(allocation.roomId.toString())?.roomNumber,
      bedLabel: bedById.get(allocation.bedId.toString())?.label,
    })),
  });
});

export const updateTenant = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = updateTenantSchema.parse(req.body);
  const tenant = await findOwnedTenant(req, req.params.id);
  if (tenant.status === 'left') {
    throw new ApiError(400, 'This tenant has already left');
  }

  const { status, expectedLeaveDate, ...profile } = data;
  Object.assign(tenant, profile);
  if (status === 'notice' && tenant.status !== 'notice') {
    tenant.status = 'notice';
    tenant.noticeDate = new Date();
  } else if (status === 'active') {
    tenant.status = 'active';
    tenant.noticeDate = undefined;
    tenant.expectedLeaveDate = undefined;
  }
  if (expectedLeaveDate) tenant.expectedLeaveDate = expectedLeaveDate;
  await tenant.save();

  res.json({ success: true, tenant });
});

export const transferTenant = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { newBedId, transferDate } = z
    .object({
      newBedId: z.string().min(1, 'New bed selection is required'),
      transferDate: z.coerce.date().default(() => new Date()),
    })
    .parse(req.body);

  const ownerId = effectiveOwnerId(req);
  const tenant = await findOwnedTenant(req, req.params.id);
  if (tenant.status === 'left') throw new ApiError(400, 'This tenant has already left');

  const current = await Allocation.findOne({ tenantId: tenant._id, status: 'active' });
  if (!current) throw new ApiError(400, 'Tenant has no active bed allocation');
  if (current.bedId.toString() === newBedId) {
    throw new ApiError(400, 'Tenant is already on this bed');
  }

  const newBed = await claimBed(ownerId, newBedId);
  try {
    const newRoom = await Room.findById(newBed.roomId);
    if (!newRoom) throw new ApiError(404, 'Room not found');

    const allocation = await Allocation.create({
      ownerId,
      propertyId: newBed.propertyId,
      roomId: newBed.roomId,
      bedId: newBed._id,
      tenantId: tenant._id,
      monthlyRent: newRoom.rentPerBed,
      startDate: transferDate,
      status: 'active',
    });

    current.status = 'ended';
    current.endDate = transferDate;
    current.endReason = 'transfer';
    await current.save();
    await releaseBed(current.bedId);

    newBed.tenantId = tenant._id;
    await newBed.save();
    tenant.propertyId = newBed.propertyId;
    await tenant.save();

    await logAudit(req, {
      action: 'tenant.transferred',
      entity: 'Tenant',
      entityId: tenant._id.toString(),
      propertyId: newBed.propertyId.toString(),
      details: `${tenant.name} transferred to Room ${newRoom.roomNumber} Bed ${newBed.label}`,
    });

    res.json({
      success: true,
      message: `Transferred to Room ${newRoom.roomNumber} Bed ${newBed.label}`,
      tenant,
      allocation,
    });
  } catch (error) {
    await releaseBed(newBed._id);
    throw error;
  }
});

export const moveOutTenant = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { moveOutDate } = z
    .object({ moveOutDate: z.coerce.date().default(() => new Date()) })
    .parse(req.body ?? {});

  const tenant = await findOwnedTenant(req, req.params.id);
  if (tenant.status === 'left') throw new ApiError(400, 'This tenant has already left');

  const current = await Allocation.findOne({ tenantId: tenant._id, status: 'active' });
  if (current) {
    current.status = 'ended';
    current.endDate = moveOutDate;
    current.endReason = 'move-out';
    await current.save();
    await releaseBed(current.bedId);
  }

  tenant.status = 'left';
  tenant.leftDate = moveOutDate;
  await tenant.save();

  await logAudit(req, {
    action: 'tenant.moved_out',
    entity: 'Tenant',
    entityId: tenant._id.toString(),
    propertyId: tenant.propertyId.toString(),
    details: `${tenant.name} moved out, deposit Rs ${tenant.depositAmount.toLocaleString('en-IN')} pending settlement`,
  });

  res.json({
    success: true,
    message: 'Tenant moved out, bed is vacant now',
    tenant,
    settlement: {
      depositAmount: tenant.depositAmount,
      note: 'Final settlement calculation comes with the billing module',
    },
  });
});
