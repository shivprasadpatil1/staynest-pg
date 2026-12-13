import type { Response } from 'express';
import { z } from 'zod';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { logAudit } from '../utils/audit';

const propertySchema = z.object({
  name: z.string().trim().min(2, 'Property name is required'),
  city: z.string().trim().min(2, 'City is required'),
  area: z.string().trim().min(2, 'Area is required'),
  address: z.string().trim().optional(),
  amenities: z.array(z.string().trim()).default([]),
  rules: z.string().trim().optional(),
  rentDueDay: z.number().int().min(1).max(28).default(5),
  graceDays: z.number().int().min(0).max(15).default(3),
  lateFeePerDay: z.number().min(0).default(50),
  noticePeriodDays: z.number().int().min(0).max(90).default(30),
  reminderSettings: z
    .object({
      beforeDue: z.boolean().default(true),
      onDue: z.boolean().default(true),
      overdue: z.boolean().default(true),
    })
    .default({ beforeDue: true, onDue: true, overdue: true }),
});

const propertyUpdateSchema = propertySchema.partial();

async function findOwnedProperty(req: AuthRequest, id: string) {
  const property = await Property.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');
  return property;
}

export const createProperty = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = propertySchema.parse(req.body);
  const property = await Property.create({
    ...data,
    ownerId: effectiveOwnerId(req),
  });
  res.status(201).json({ success: true, property });
});

export const listProperties = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ownerId = effectiveOwnerId(req);
  const properties = await Property.find({ ownerId, isActive: true }).sort({ createdAt: 1 });

  const withStats = await Promise.all(
    properties.map(async (property) => {
      const [totalRooms, totalBeds, vacantBeds, occupiedBeds] = await Promise.all([
        Room.countDocuments({ propertyId: property._id }),
        Bed.countDocuments({ propertyId: property._id }),
        Bed.countDocuments({ propertyId: property._id, status: 'vacant' }),
        Bed.countDocuments({ propertyId: property._id, status: 'occupied' }),
      ]);
      return {
        ...property.toObject(),
        stats: {
          totalRooms,
          totalBeds,
          vacantBeds,
          occupiedBeds,
          occupancyPercent:
            totalBeds === 0 ? 0 : Math.round((occupiedBeds / totalBeds) * 100),
        },
      };
    }),
  );

  res.json({ success: true, properties: withStats });
});

export const getProperty = asyncHandler(async (req: AuthRequest, res: Response) => {
  const property = await findOwnedProperty(req, req.params.id);
  res.json({ success: true, property });
});

export const updateProperty = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = propertyUpdateSchema.parse(req.body);
  const property = await findOwnedProperty(req, req.params.id);
  Object.assign(property, data);
  await property.save();
  await logAudit(req, {
    action: 'property.updated',
    entity: 'Property',
    entityId: property._id.toString(),
    propertyId: property._id.toString(),
    details: `${property.name} settings updated (due day ${property.rentDueDay}, grace ${property.graceDays} days, late fee Rs ${property.lateFeePerDay}/day)`,
  });
  res.json({ success: true, property });
});

/** Soft delete — old rent/payment history stays safe for reports. */
export const deleteProperty = asyncHandler(async (req: AuthRequest, res: Response) => {
  const property = await findOwnedProperty(req, req.params.id);
  const occupied = await Bed.countDocuments({
    propertyId: property._id,
    status: 'occupied',
  });
  if (occupied > 0) {
    throw new ApiError(400, 'Cannot delete a property with tenants still living in it');
  }
  property.isActive = false;
  await property.save();
  res.json({ success: true, message: 'Property removed' });
});
