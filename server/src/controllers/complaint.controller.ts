import type { Response } from 'express';
import { z } from 'zod';
import { Complaint, type IComplaint } from '../models/Complaint';
import { Property } from '../models/Property';
import { Tenant } from '../models/Tenant';
import { Allocation } from '../models/Allocation';
import { Room } from '../models/Room';
import { User } from '../models/User';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import type { HydratedDocument } from 'mongoose';

const categorySchema = z.enum([
  'plumbing',
  'electrical',
  'internet',
  'food',
  'cleaning',
  'other',
]);

const createSchema = z.object({
  propertyId: z.string().min(1),
  tenantId: z.string().optional(),
  title: z.string().trim().min(3, 'Complaint title is required'),
  description: z.string().trim().optional(),
  category: categorySchema,
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

function resolutionHours(complaint: IComplaint): number | null {
  if (!complaint.resolvedAt) return null;
  const ms = complaint.resolvedAt.getTime() - complaint.createdAt.getTime();
  return Math.round((ms / (60 * 60 * 1000)) * 10) / 10;
}

async function findOwnedComplaint(req: AuthRequest, id: string) {
  const complaint = await Complaint.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
  });
  if (!complaint) throw new ApiError(404, 'Complaint not found');
  return complaint;
}

export const createComplaint = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = createSchema.parse(req.body);
  const ownerId = effectiveOwnerId(req);

  const property = await Property.findOne({
    _id: data.propertyId,
    ownerId,
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');

  let roomId: string | undefined;
  if (data.tenantId) {
    const tenant = await Tenant.findOne({ _id: data.tenantId, ownerId });
    if (!tenant) throw new ApiError(404, 'Tenant not found');
    const allocation = await Allocation.findOne({
      tenantId: tenant._id,
      status: 'active',
    });
    roomId = allocation?.roomId.toString();
  }

  const complaint = await Complaint.create({
    ownerId,
    propertyId: property._id,
    tenantId: data.tenantId,
    roomId,
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    status: 'open',
    comments: [],
  });

  res.status(201).json({ success: true, complaint });
});

export const listComplaints = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, status, priority } = z
    .object({
      propertyId: z.string().min(1),
      status: z.enum(['open', 'in_progress', 'resolved']).optional(),
      priority: z.enum(['low', 'medium', 'high']).optional(),
    })
    .parse(req.query);

  const filter: Record<string, unknown> = {
    ownerId: effectiveOwnerId(req),
    propertyId,
  };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;

  const complaints = await Complaint.find(filter).sort({ createdAt: -1 });
  const tenants = await Tenant.find({
    _id: { $in: complaints.map((c) => c.tenantId).filter(Boolean) },
  });
  const rooms = await Room.find({
    _id: { $in: complaints.map((c) => c.roomId).filter(Boolean) },
  });
  const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));

  const all = await Complaint.find({
    ownerId: effectiveOwnerId(req),
    propertyId,
  });
  const resolved = all.filter((c) => c.status === 'resolved' && c.resolvedAt);
  const avgResolutionHours =
    resolved.length === 0
      ? null
      : Math.round(
          (resolved.reduce((sum, c) => sum + (resolutionHours(c) ?? 0), 0) /
            resolved.length) *
            10,
        ) / 10;

  res.json({
    success: true,
    complaints: complaints.map((complaint) => ({
      ...complaint.toObject(),
      tenantName: complaint.tenantId
        ? tenantById.get(complaint.tenantId.toString())?.name
        : undefined,
      roomNumber: complaint.roomId
        ? roomById.get(complaint.roomId.toString())?.roomNumber
        : undefined,
      resolutionHours: resolutionHours(complaint),
    })),
    summary: {
      open: all.filter((c) => c.status === 'open').length,
      inProgress: all.filter((c) => c.status === 'in_progress').length,
      resolved: resolved.length,
      avgResolutionHours,
    },
  });
});

export const updateComplaintStatus = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const { status } = z
      .object({ status: z.enum(['open', 'in_progress', 'resolved']) })
      .parse(req.body);
    const complaint = await findOwnedComplaint(req, req.params.id);

    complaint.status = status;
    complaint.resolvedAt = status === 'resolved' ? new Date() : undefined;
    await complaint.save();

    res.json({
      success: true,
      complaint: {
        ...complaint.toObject(),
        resolutionHours: resolutionHours(complaint),
      },
    });
  },
);

/** Assign the complaint to the logged-in owner/manager. */
export const assignComplaintToMe = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const complaint = await findOwnedComplaint(req, req.params.id);
    const me = await User.findById(req.user?.sub);
    complaint.assignedTo = req.user?.sub as never;
    complaint.assignedToName = me?.name;
    if (complaint.status === 'open') complaint.status = 'in_progress';
    await complaint.save();
    res.json({ success: true, complaint });
  },
);

export const addComplaintComment = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const { text } = z
      .object({ text: z.string().trim().min(1, 'Comment is required') })
      .parse(req.body);
    const complaint: HydratedDocument<IComplaint> = await findOwnedComplaint(
      req,
      req.params.id,
    );
    const me = await User.findById(req.user?.sub);
    complaint.comments.push({
      authorId: req.user?.sub as never,
      authorName: me?.name ?? 'Team',
      text,
      createdAt: new Date(),
    });
    await complaint.save();
    res.status(201).json({ success: true, complaint });
  },
);
