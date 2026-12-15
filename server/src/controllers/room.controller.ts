import type { Response } from 'express';
import { z } from 'zod';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';

const roomSchema = z.object({
  floor: z.number().int().min(0).max(100),
  roomNumber: z.string().trim().min(1, 'Room number is required'),
  capacity: z.number().int().min(1).max(10),
  rentPerBed: z.number().positive('Rent per bed must be greater than zero').max(1000000),
});

const roomUpdateSchema = z.object({
  floor: z.number().int().min(0).max(100).optional(),
  roomNumber: z.string().trim().min(1).optional(),
  rentPerBed: z.number().positive().max(1000000).optional(),
});

async function findOwnedProperty(req: AuthRequest, id: string) {
  const property = await Property.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');
  return property;
}

/** Creating a room auto-creates its beds: capacity 3 → Bed A, B, C. */
export const createRoom = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = roomSchema.parse(req.body);
  const property = await findOwnedProperty(req, req.params.propertyId);
  const ownerId = effectiveOwnerId(req);

  const duplicate = await Room.findOne({
    propertyId: property._id,
    roomNumber: data.roomNumber,
  });
  if (duplicate) {
    throw new ApiError(409, `Room ${data.roomNumber} already exists in this property`);
  }

  const room = await Room.create({ ...data, ownerId, propertyId: property._id });
  const beds = await Bed.insertMany(
    Array.from({ length: data.capacity }, (_, index) => ({
      ownerId,
      propertyId: property._id,
      roomId: room._id,
      label: String.fromCharCode(65 + index),
      status: 'vacant' as const,
    })),
  );

  res.status(201).json({ success: true, room, beds });
});

export const listRooms = asyncHandler(async (req: AuthRequest, res: Response) => {
  const property = await findOwnedProperty(req, req.params.propertyId);
  const { floor, status, search } = req.query;

  const filter: Record<string, unknown> = { propertyId: property._id };
  if (floor !== undefined) filter.floor = Number(floor);
  if (typeof search === 'string' && search.trim()) {
    filter.roomNumber = { $regex: search.trim(), $options: 'i' };
  }

  const rooms = await Room.find(filter).sort({ floor: 1, roomNumber: 1 });
  const beds = await Bed.find({ propertyId: property._id }).sort({ label: 1 });

  const bedsByRoom = new Map<string, typeof beds>();
  for (const bed of beds) {
    const key = bed.roomId.toString();
    bedsByRoom.set(key, [...(bedsByRoom.get(key) ?? []), bed]);
  }

  let result = rooms.map((room) => ({
    ...room.toObject(),
    beds: bedsByRoom.get(room._id.toString()) ?? [],
  }));

  if (typeof status === 'string' && status) {
    result = result.filter((room) => room.beds.some((bed) => bed.status === status));
  }

  res.json({ success: true, rooms: result });
});

export const updateRoom = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = roomUpdateSchema.parse(req.body);
  const property = await findOwnedProperty(req, req.params.propertyId);
  const room = await Room.findOne({ _id: req.params.roomId, propertyId: property._id });
  if (!room) throw new ApiError(404, 'Room not found');

  if (data.roomNumber && data.roomNumber !== room.roomNumber) {
    const duplicate = await Room.findOne({
      propertyId: property._id,
      roomNumber: data.roomNumber,
      _id: { $ne: room._id },
    });
    if (duplicate) {
      throw new ApiError(409, `Room ${data.roomNumber} already exists in this property`);
    }
  }

  Object.assign(room, data);
  await room.save();
  res.json({ success: true, room });
});

export const deleteRoom = asyncHandler(async (req: AuthRequest, res: Response) => {
  const property = await findOwnedProperty(req, req.params.propertyId);
  const room = await Room.findOne({ _id: req.params.roomId, propertyId: property._id });
  if (!room) throw new ApiError(404, 'Room not found');

  const occupied = await Bed.countDocuments({ roomId: room._id, status: 'occupied' });
  if (occupied > 0) {
    throw new ApiError(400, 'Cannot delete a room while a tenant is living in it');
  }

  await Bed.deleteMany({ roomId: room._id });
  await room.deleteOne();
  res.json({ success: true, message: 'Room deleted' });
});

/**
 * Manual bed status change. 'occupied' is never set by hand —
 * only the tenant allocation module can occupy a bed.
 */
export const updateBedStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { status } = z
    .object({ status: z.enum(['vacant', 'maintenance']) })
    .parse(req.body);

  const bed = await Bed.findOne({
    _id: req.params.bedId,
    ownerId: effectiveOwnerId(req),
  });
  if (!bed) throw new ApiError(404, 'Bed not found');
  if (bed.status === 'occupied') {
    throw new ApiError(400, 'This bed is occupied — move the tenant out first');
  }

  bed.status = status;
  await bed.save();
  res.json({ success: true, bed });
});
