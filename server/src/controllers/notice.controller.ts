import type { Response } from 'express';
import { z } from 'zod';
import { Notice } from '../models/Notice';
import { MessMenu } from '../models/MessMenu';
import { Property } from '../models/Property';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';

async function findOwnedProperty(req: AuthRequest, id: string) {
  const property = await Property.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');
  return property;
}

export const createNotice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = z
    .object({
      propertyId: z.string().optional(),
      title: z.string().trim().min(3, 'Notice title is required'),
      message: z.string().trim().min(3, 'Notice message is required'),
      audience: z.enum(['all', 'tenants', 'managers']).default('all'),
      isPinned: z.boolean().default(false),
      expiresAt: z.coerce.date().refine((date) => date.getTime() > Date.now(), 'Notice expiry must be in the future').optional(),
    })
    .parse(req.body);

  if (data.propertyId) await findOwnedProperty(req, data.propertyId);

  const notice = await Notice.create({
    ownerId: effectiveOwnerId(req),
    propertyId: data.propertyId,
    title: data.title,
    message: data.message,
    audience: data.audience,
    isPinned: data.isPinned,
    expiresAt: data.expiresAt,
    createdBy: req.user?.sub,
  });
  res.status(201).json({ success: true, notice });
});

/** Property notices + notices sent to all properties, expired ones hidden. */
export const listNotices = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId } = z.object({ propertyId: z.string().min(1) }).parse(req.query);
  await findOwnedProperty(req, propertyId);

  const notices = await Notice.find({
    ownerId: effectiveOwnerId(req),
    $and: [
      { $or: [{ propertyId }, { propertyId: { $exists: false } }, { propertyId: null }] },
      {
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: null },
          { expiresAt: { $gte: new Date() } },
        ],
      },
    ],
  }).sort({ isPinned: -1, createdAt: -1 });

  res.json({ success: true, notices });
});

export const deleteNotice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const notice = await Notice.findOne({
    _id: req.params.id,
    ownerId: effectiveOwnerId(req),
  });
  if (!notice) throw new ApiError(404, 'Notice not found');
  await notice.deleteOne();
  res.json({ success: true, message: 'Notice deleted' });
});

export const getMessMenu = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId } = z.object({ propertyId: z.string().min(1) }).parse(req.query);
  const property = await findOwnedProperty(req, propertyId);
  const saved = await MessMenu.find({ propertyId: property._id });
  const byDay = new Map(saved.map((menu) => [menu.dayOfWeek, menu]));

  const menu = Array.from({ length: 7 }, (_, dayOfWeek) => {
    const existing = byDay.get(dayOfWeek);
    return {
      dayOfWeek,
      breakfast: existing?.breakfast ?? '',
      lunch: existing?.lunch ?? '',
      dinner: existing?.dinner ?? '',
    };
  });

  res.json({ success: true, menu });
});

export const updateMessMenu = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, menu } = z
    .object({
      propertyId: z.string().min(1),
      menu: z
        .array(
          z.object({
            dayOfWeek: z.number().int().min(0).max(6),
            breakfast: z.string().trim().default(''),
            lunch: z.string().trim().default(''),
            dinner: z.string().trim().default(''),
          }),
        )
        .min(1)
        .max(7),
    })
    .parse(req.body);

  const property = await findOwnedProperty(req, propertyId);
  const ownerId = effectiveOwnerId(req);

  for (const day of menu) {
    await MessMenu.findOneAndUpdate(
      { propertyId: property._id, dayOfWeek: day.dayOfWeek },
      {
        $set: {
          ownerId,
          breakfast: day.breakfast,
          lunch: day.lunch,
          dinner: day.dinner,
        },
      },
      { upsert: true, new: true },
    );
  }

  const saved = await MessMenu.find({ propertyId: property._id }).sort({ dayOfWeek: 1 });
  res.json({ success: true, menu: saved });
});
