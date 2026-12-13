import { Schema, model, type Types } from 'mongoose';

export interface INotice {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  /** Null means the notice goes to every property of this owner. */
  propertyId?: Types.ObjectId;
  title: string;
  message: string;
  audience: 'all' | 'tenants' | 'managers';
  isPinned: boolean;
  expiresAt?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const noticeSchema = new Schema<INotice>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true },
    audience: { type: String, enum: ['all', 'tenants', 'managers'], default: 'all' },
    isPinned: { type: Boolean, default: false },
    expiresAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export const Notice = model<INotice>('Notice', noticeSchema);
