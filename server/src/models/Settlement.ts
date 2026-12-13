import { Schema, model, type Types } from 'mongoose';

export interface ISettlement {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  depositAmount: number;
  pendingRent: number;
  damageCharges: number;
  otherCharges: number;
  totalDeductions: number;
  refundAmount: number;
  payableAmount: number;
  status: 'completed';
  note?: string;
  completedBy: Types.ObjectId;
  completedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const settlementSchema = new Schema<ISettlement>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, unique: true },
    depositAmount: { type: Number, required: true, min: 0 },
    pendingRent: { type: Number, required: true, min: 0 },
    damageCharges: { type: Number, default: 0, min: 0 },
    otherCharges: { type: Number, default: 0, min: 0 },
    totalDeductions: { type: Number, required: true, min: 0 },
    refundAmount: { type: Number, required: true, min: 0 },
    payableAmount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['completed'], default: 'completed' },
    note: { type: String, trim: true },
    completedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    completedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export const Settlement = model<ISettlement>('Settlement', settlementSchema);
