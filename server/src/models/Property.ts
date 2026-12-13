import { Schema, model, type Types } from 'mongoose';

export interface IProperty {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  name: string;
  city: string;
  area: string;
  address?: string;
  amenities: string[];
  rules?: string;
  rentDueDay: number;
  graceDays: number;
  lateFeePerDay: number;
  noticePeriodDays: number;
  reminderSettings: {
    beforeDue: boolean;
    onDue: boolean;
    overdue: boolean;
  };
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const propertySchema = new Schema<IProperty>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    city: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    amenities: { type: [String], default: [] },
    rules: { type: String, trim: true },
    rentDueDay: { type: Number, default: 5, min: 1, max: 28 },
    graceDays: { type: Number, default: 3, min: 0, max: 15 },
    lateFeePerDay: { type: Number, default: 50, min: 0 },
    noticePeriodDays: { type: Number, default: 30, min: 0, max: 90 },
    reminderSettings: {
      beforeDue: { type: Boolean, default: true },
      onDue: { type: Boolean, default: true },
      overdue: { type: Boolean, default: true },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Property = model<IProperty>('Property', propertySchema);
