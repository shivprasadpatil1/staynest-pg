import { Schema, model, type Types } from 'mongoose';
import type { BillStatus } from '../utils/billing';

export interface IRentBill {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  allocationId: Types.ObjectId;
  month: string;
  dueDate: Date;
  rentAmount: number;
  previousBalance: number;
  lateFee: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: BillStatus;
  createdAt: Date;
  updatedAt: Date;
}

const rentBillSchema = new Schema<IRentBill>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    allocationId: { type: Schema.Types.ObjectId, ref: 'Allocation', required: true },
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    dueDate: { type: Date, required: true },
    rentAmount: { type: Number, required: true, min: 0 },
    previousBalance: { type: Number, default: 0, min: 0 },
    lateFee: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    balance: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'partial', 'paid', 'overdue'],
      default: 'pending',
      index: true,
    },
  },
  { timestamps: true },
);

// One bill per tenant per month — generating twice never duplicates.
rentBillSchema.index({ tenantId: 1, month: 1 }, { unique: true });
rentBillSchema.index({ propertyId: 1, month: 1 });

export const RentBill = model<IRentBill>('RentBill', rentBillSchema);
