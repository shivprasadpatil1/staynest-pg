import { Schema, model, type Types } from 'mongoose';

export interface IRoom {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  floor: number;
  roomNumber: string;
  capacity: number;
  rentPerBed: number;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new Schema<IRoom>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    floor: { type: Number, required: true, min: 0, max: 100 },
    roomNumber: { type: String, required: true, trim: true, maxlength: 20 },
    capacity: { type: Number, required: true, min: 1, max: 10 },
    rentPerBed: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

// Same room number cannot repeat inside one property.
roomSchema.index({ propertyId: 1, roomNumber: 1 }, { unique: true });

export const Room = model<IRoom>('Room', roomSchema);
