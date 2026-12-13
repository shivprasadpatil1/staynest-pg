import { Schema, model, type Types } from 'mongoose';

export type ReminderType = 'before_due' | 'on_due' | 'overdue';
export type NotificationStatus = 'queued' | 'sent' | 'failed' | 'skipped';

export interface INotification {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId: Types.ObjectId;
  billId: Types.ObjectId;
  type: ReminderType;
  channel: 'email';
  recipientEmail?: string;
  subject: string;
  message: string;
  status: NotificationStatus;
  dedupeKey: string;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    billId: { type: Schema.Types.ObjectId, ref: 'RentBill', required: true, index: true },
    type: { type: String, enum: ['before_due', 'on_due', 'overdue'], required: true },
    channel: { type: String, enum: ['email'], default: 'email' },
    recipientEmail: { type: String, trim: true, lowercase: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ['queued', 'sent', 'failed', 'skipped'],
      default: 'queued',
      index: true,
    },
    // Same bill + same reminder type + same day can never be sent twice.
    dedupeKey: { type: String, required: true, unique: true },
    sentAt: { type: Date },
  },
  { timestamps: true },
);

export const Notification = model<INotification>('Notification', notificationSchema);
