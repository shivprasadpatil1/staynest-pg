import { Schema, model, type Types } from 'mongoose';

export type PaymentMode = 'cash' | 'upi' | 'bank' | 'online' | 'deposit';
export type PaymentStatus = 'completed' | 'reversed';

export interface IPayment {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  billId: Types.ObjectId;
  amount: number;
  mode: PaymentMode;
  paidAt: Date;
  receiptNumber: string;
  note?: string;
  recordedBy: Types.ObjectId;
  status: PaymentStatus;
  reversalReason?: string;
  reversedBy?: Types.ObjectId;
  reversedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    billId: { type: Schema.Types.ObjectId, ref: 'RentBill', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: ['cash', 'upi', 'bank', 'online', 'deposit'], required: true },
    paidAt: { type: Date, required: true },
    receiptNumber: { type: String, required: true, unique: true },
    note: { type: String, trim: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['completed', 'reversed'], default: 'completed' },
    reversalReason: { type: String, trim: true },
    reversedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reversedAt: { type: Date },
  },
  { timestamps: true },
);

export const Payment = model<IPayment>('Payment', paymentSchema);
