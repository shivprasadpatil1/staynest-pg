import { Schema, model, type Types } from 'mongoose';

export type ComplaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'internet'
  | 'food'
  | 'cleaning'
  | 'other';
export type ComplaintPriority = 'low' | 'medium' | 'high';
export type ComplaintStatus = 'open' | 'in_progress' | 'resolved';

export interface IComplaintComment {
  authorId: Types.ObjectId;
  authorName: string;
  text: string;
  createdAt: Date;
}

export interface IComplaint {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  tenantId?: Types.ObjectId;
  roomId?: Types.ObjectId;
  title: string;
  description?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assignedTo?: Types.ObjectId;
  assignedToName?: string;
  comments: IComplaintComment[];
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const complaintSchema = new Schema<IComplaint>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room' },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true },
    category: {
      type: String,
      enum: ['plumbing', 'electrical', 'internet', 'food', 'cleaning', 'other'],
      required: true,
    },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
      index: true,
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedToName: { type: String, trim: true },
    comments: [
      {
        authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        authorName: { type: String, required: true },
        text: { type: String, required: true, trim: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    resolvedAt: { type: Date },
  },
  { timestamps: true },
);

export const Complaint = model<IComplaint>('Complaint', complaintSchema);
