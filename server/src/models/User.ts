import { Schema, model, type Types } from 'mongoose';

export type UserRole = 'owner' | 'manager' | 'tenant';

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: UserRole;
  /** For manager/tenant accounts: the owner they belong to. Owners have no ownerId. */
  ownerId?: Types.ObjectId;
  refreshTokenHash?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['owner', 'manager', 'tenant'], required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    refreshTokenHash: { type: String, select: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);
