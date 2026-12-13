import { Schema, model, type Types } from 'mongoose';

export type AllocationStatus = 'active' | 'ended';
export type AllocationEndReason = 'transfer' | 'move-out';

export interface IAllocation {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  roomId: Types.ObjectId;
  bedId: Types.ObjectId;
  tenantId: Types.ObjectId;
  monthlyRent: number;
  startDate: Date;
  endDate?: Date;
  status: AllocationStatus;
  endReason?: AllocationEndReason;
  createdAt: Date;
  updatedAt: Date;
}

const allocationSchema = new Schema<IAllocation>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    monthlyRent: { type: Number, required: true, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    status: { type: String, enum: ['active', 'ended'], default: 'active', index: true },
    endReason: { type: String, enum: ['transfer', 'move-out'] },
  },
  { timestamps: true },
);

export const Allocation = model<IAllocation>('Allocation', allocationSchema);
