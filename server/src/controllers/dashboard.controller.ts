import type { Response } from 'express';
import { z } from 'zod';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { Tenant } from '../models/Tenant';
import { RentBill } from '../models/RentBill';
import { Payment } from '../models/Payment';
import { Expense } from '../models/Expense';
import { Complaint } from '../models/Complaint';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { monthEnd, monthStart } from '../utils/billing';

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function lastMonths(month: string, count: number): string[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    result.push(monthKey(new Date(Date.UTC(year, monthNumber - 1 - i, 1))));
  }
  return result;
}

export const getDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, month } = z
    .object({
      propertyId: z.string().min(1),
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format')
        .default(() => monthKey(new Date())),
    })
    .parse(req.query);

  const ownerId = effectiveOwnerId(req);
  const property = await Property.findOne({ _id: propertyId, ownerId, isActive: true });
  if (!property) throw new ApiError(404, 'Property not found');

  const [totalRooms, beds, bills, expenses, activeTenants, noticeTenants, openComplaints] =
    await Promise.all([
      Room.countDocuments({ propertyId: property._id }),
      Bed.find({ propertyId: property._id }),
      RentBill.find({ propertyId: property._id, month }),
      Expense.find({
        propertyId: property._id,
        date: { $gte: monthStart(month), $lte: monthEnd(month) },
      }),
      Tenant.countDocuments({ propertyId: property._id, status: 'active' }),
      Tenant.countDocuments({ propertyId: property._id, status: 'notice' }),
      Complaint.countDocuments({
        propertyId: property._id,
        status: { $in: ['open', 'in_progress'] },
      }),
    ]);

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((bed) => bed.status === 'occupied').length;
  const vacantBeds = beds.filter((bed) => bed.status === 'vacant').length;
  const maintenanceBeds = beds.filter((bed) => bed.status === 'maintenance').length;

  const totalBilled = bills.reduce((sum, bill) => sum + bill.totalAmount, 0);
  const totalCollected = bills.reduce((sum, bill) => sum + bill.paidAmount, 0);
  const totalPending = bills.reduce((sum, bill) => sum + bill.balance, 0);
  const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const expensesByCategory = expenses.reduce<Record<string, number>>((acc, expense) => {
    acc[expense.category] = (acc[expense.category] ?? 0) + expense.amount;
    return acc;
  }, {});

  // Cash actually received in each of the last 6 months (completed payments only).
  const months = lastMonths(month, 6);
  const payments = await Payment.find({
    propertyId: property._id,
    status: 'completed',
    paidAt: { $gte: monthStart(months[0]), $lte: monthEnd(month) },
  });
  const monthlyCollection = months.map((key) => ({
    month: key,
    amount: payments
      .filter((payment) => monthKey(payment.paidAt) === key)
      .reduce((sum, payment) => sum + payment.amount, 0),
  }));

  const overdueBills = bills
    .filter((bill) => bill.status === 'overdue')
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 5);
  const overdueTenants = await Tenant.find({
    _id: { $in: overdueBills.map((bill) => bill.tenantId) },
  });
  const tenantById = new Map(overdueTenants.map((t) => [t._id.toString(), t]));

  res.json({
    success: true,
    dashboard: {
      property: {
        _id: property._id,
        name: property.name,
        area: property.area,
        city: property.city,
      },
      month,
      occupancy: {
        totalRooms,
        totalBeds,
        occupiedBeds,
        vacantBeds,
        maintenanceBeds,
        occupancyPercent:
          totalBeds === 0 ? 0 : Math.round((occupiedBeds / totalBeds) * 100),
      },
      tenants: { active: activeTenants, notice: noticeTenants },
      complaints: { open: openComplaints },
      billing: {
        totalBilled,
        totalCollected,
        totalPending,
        overdueCount: bills.filter((bill) => bill.status === 'overdue').length,
        collectionPercent:
          totalBilled === 0 ? 0 : Math.round((totalCollected / totalBilled) * 100),
      },
      expenses: { total: totalExpenses, byCategory: expensesByCategory },
      profit: totalCollected - totalExpenses,
      monthlyCollection,
      attention: overdueBills.map((bill) => ({
        tenantName: tenantById.get(bill.tenantId.toString())?.name,
        balance: bill.balance,
        dueDate: bill.dueDate,
      })),
    },
  });
});
