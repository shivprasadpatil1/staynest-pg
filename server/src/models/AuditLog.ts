import { Schema, model, type Types } from 'mongoose';

export interface IAuditLog {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId?: Types.ObjectId;
  actorId: Types.ObjectId;
  actorName: string;
  action: string;
  entity: string;
  entityId?: string;
  details: string;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    action: { type: String, required: true, index: true },
    entity: { type: String, required: true },
    entityId: { type: String },
    details: { type: String, required: true },
  },
  { timestamps: true },
);

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
