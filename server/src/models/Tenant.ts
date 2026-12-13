import { Schema, model, type Types } from 'mongoose';

export type TenantStatus = 'active' | 'notice' | 'left';

export interface ITenant {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  userId?: Types.ObjectId;
  name: string;
  phone: string;
  email?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  idProofType?: string;
  idProofNumber?: string;
  depositAmount: number;
  joiningDate: Date;
  status: TenantStatus;
  noticeDate?: Date;
  expectedLeaveDate?: Date;
  leftDate?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenant>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    emergencyName: { type: String, trim: true },
    emergencyPhone: { type: String, trim: true },
    idProofType: { type: String, trim: true },
    idProofNumber: { type: String, trim: true, select: false },
    depositAmount: { type: Number, default: 0, min: 0 },
    joiningDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['active', 'notice', 'left'],
      default: 'active',
      index: true,
    },
    noticeDate: { type: Date },
    expectedLeaveDate: { type: Date },
    leftDate: { type: Date },
    notes: { type: String, trim: true },
  },
  { timestamps: true },
);

tenantSchema.index({ ownerId: 1, phone: 1 });

export const Tenant = model<ITenant>('Tenant', tenantSchema);
