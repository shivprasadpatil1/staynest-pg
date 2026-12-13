import { Schema, model, type Types } from 'mongoose';

export interface IMessMenu {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday */
  dayOfWeek: number;
  breakfast: string;
  lunch: string;
  dinner: string;
  createdAt: Date;
  updatedAt: Date;
}

const messMenuSchema = new Schema<IMessMenu>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    breakfast: { type: String, default: '', trim: true },
    lunch: { type: String, default: '', trim: true },
    dinner: { type: String, default: '', trim: true },
  },
  { timestamps: true },
);

messMenuSchema.index({ propertyId: 1, dayOfWeek: 1 }, { unique: true });

export const MessMenu = model<IMessMenu>('MessMenu', messMenuSchema);
