import type { Response } from 'express';
import { z } from 'zod';
import { Expense } from '../models/Expense';
import { Property } from '../models/Property';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { monthEnd, monthStart } from '../utils/billing';

const categorySchema = z.enum([
  'food',
  'staff',
  'electricity',
  'maintenance',
  'internet',
  'water',
  'other',
]);

const expenseSchema = z.object({
  propertyId: z.string().min(1),
  category: categorySchema,
  amount: z.number().positive('Amount must be greater than zero').max(10000000),
  date: z.coerce.date().refine((date) => date.getTime() <= Date.now() + 24 * 60 * 60 * 1000, 'Expense date cannot be in the future').default(() => new Date()),
  note: z.string().trim().optional(),
});

async function findOwnedProperty(req: AuthRequest, id: string) {
  const property = await Property.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');
  return property;
}

export const createExpense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = expenseSchema.parse(req.body);
  const property = await findOwnedProperty(req, data.propertyId);
  const expense = await Expense.create({
    ...data,
    propertyId: property._id,
    ownerId: effectiveOwnerId(req),
    createdBy: req.user?.sub,
  });
  res.status(201).json({ success: true, expense });
});

export const listExpenses = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, month, category } = z
    .object({
      propertyId: z.string().min(1),
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format'),
      category: categorySchema.optional(),
    })
    .parse(req.query);

  const property = await findOwnedProperty(req, propertyId);
  const filter: Record<string, unknown> = {
    ownerId: effectiveOwnerId(req),
    propertyId: property._id,
    date: { $gte: monthStart(month), $lte: monthEnd(month) },
  };
  if (category) filter.category = category;

  const expenses = await Expense.find(filter).sort({ date: -1, createdAt: -1 });
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const byCategory = expenses.reduce<Record<string, number>>((acc, expense) => {
    acc[expense.category] = (acc[expense.category] ?? 0) + expense.amount;
    return acc;
  }, {});

  res.json({ success: true, expenses, summary: { total, byCategory } });
});

export const updateExpense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = expenseSchema.partial().omit({ propertyId: true }).parse(req.body);
  const expense = await Expense.findOne({
    _id: req.params.id,
    ownerId: effectiveOwnerId(req),
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  Object.assign(expense, data);
  await expense.save();
  res.json({ success: true, expense });
});

export const deleteExpense = asyncHandler(async (req: AuthRequest, res: Response) => {
  const expense = await Expense.findOne({
    _id: req.params.id,
    ownerId: effectiveOwnerId(req),
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  await expense.deleteOne();
  res.json({ success: true, message: 'Expense deleted' });
});
