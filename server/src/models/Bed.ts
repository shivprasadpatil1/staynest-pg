import { Schema, model, type Types } from 'mongoose';

export type BedStatus = 'vacant' | 'occupied' | 'maintenance';

export interface IBed {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  roomId: Types.ObjectId;
  label: string;
  status: BedStatus;
  tenantId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bedSchema = new Schema<IBed>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    label: { type: String, required: true, trim: true, maxlength: 5 },
    status: {
      type: String,
      enum: ['vacant', 'occupied', 'maintenance'],
      default: 'vacant',
      index: true,
    },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant' },
  },
  { timestamps: true },
);

bedSchema.index({ roomId: 1, label: 1 }, { unique: true });

export const Bed = model<IBed>('Bed', bedSchema);
