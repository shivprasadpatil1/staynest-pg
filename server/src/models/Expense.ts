import { Schema, model, type Types } from 'mongoose';

export type ExpenseCategory =
  | 'food'
  | 'staff'
  | 'electricity'
  | 'maintenance'
  | 'internet'
  | 'water'
  | 'other';

export interface IExpense {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  propertyId: Types.ObjectId;
  category: ExpenseCategory;
  amount: number;
  date: Date;
  note?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    category: {
      type: String,
      enum: ['food', 'staff', 'electricity', 'maintenance', 'internet', 'water', 'other'],
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true, index: true },
    note: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export const Expense = model<IExpense>('Expense', expenseSchema);
