import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { Property, type IProperty } from '../models/Property';
import { Allocation } from '../models/Allocation';
import { Tenant } from '../models/Tenant';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { RentBill, type IRentBill } from '../models/RentBill';
import { Payment } from '../models/Payment';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import {
  billStatus,
  calculateLateFee,
  dueDateFor,
  monthEnd,
  monthStart,
  proratedRent,
} from '../utils/billing';
import type { HydratedDocument } from 'mongoose';
import { logAudit } from '../utils/audit';
import { sendReceiptPdf } from '../services/receipt';

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format');

async function findOwnedProperty(req: AuthRequest, id: string) {
  const property = await Property.findOne({
    _id: id,
    ownerId: effectiveOwnerId(req),
    isActive: true,
  });
  if (!property) throw new ApiError(404, 'Property not found');
  return property;
}

/** Late fee and status move with time, so refresh them before showing a bill. */
async function refreshBill(
  bill: HydratedDocument<IRentBill>,
  property: IProperty,
  asOf: Date,
) {
  if (bill.status === 'paid') return bill;
  bill.lateFee = calculateLateFee(
    bill.dueDate,
    property.graceDays,
    property.lateFeePerDay,
    asOf,
    bill.rentAmount,
  );
  bill.totalAmount = bill.rentAmount + bill.lateFee;
  bill.balance = Math.max(bill.totalAmount - bill.paidAmount, 0);
  bill.status = billStatus(
    bill.totalAmount,
    bill.paidAmount,
    bill.dueDate,
    property.graceDays,
    asOf,
  );
  await bill.save();
  return bill;
}

export const generateBills = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, month, asOf } = z
    .object({
      propertyId: z.string().min(1),
      month: monthSchema,
      asOf: z.coerce.date().default(() => new Date()),
    })
    .parse(req.body);

  const ownerId = effectiveOwnerId(req);
  const property = await findOwnedProperty(req, propertyId);
  const start = monthStart(month);
  const end = monthEnd(month);

  const allocations = await Allocation.find({
    ownerId,
    propertyId: property._id,
    startDate: { $lte: end },
    $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: start } }],
  }).sort({ startDate: 1 });

  // A tenant who transferred mid-month still gets one bill for the month.
  const byTenant = new Map<string, typeof allocations>();
  for (const allocation of allocations) {
    const key = allocation.tenantId.toString();
    byTenant.set(key, [...(byTenant.get(key) ?? []), allocation]);
  }

  let created = 0;
  let skipped = 0;
  const bills: HydratedDocument<IRentBill>[] = [];

  for (const [tenantId, tenantAllocations] of byTenant) {
    const existing = await RentBill.findOne({ tenantId, month });
    if (existing) {
      skipped += 1;
      bills.push(await refreshBill(existing, property, asOf));
      continue;
    }

    const latest = tenantAllocations[tenantAllocations.length - 1];
    const stayStart = tenantAllocations[0].startDate;
    const stayEnd = latest.endDate;
    const rentAmount = proratedRent(latest.monthlyRent, month, stayStart, stayEnd);
    if (rentAmount <= 0) {
      skipped += 1;
      continue;
    }

    const previousBills = await RentBill.find({ tenantId, month: { $lt: month } });
    const previousBalance = previousBills.reduce((sum, bill) => sum + bill.balance, 0);
    // A tenant who joins after the normal due date is not late from day one:
    // their first bill is due on the joining date, grace period still applies.
    const normalDueDate = dueDateFor(month, property.rentDueDay);
    const dueDate =
      stayStart > normalDueDate && stayStart <= end ? stayStart : normalDueDate;
    const lateFee = calculateLateFee(
      dueDate,
      property.graceDays,
      property.lateFeePerDay,
      asOf,
      rentAmount,
    );
    const totalAmount = rentAmount + lateFee;

    const bill = await RentBill.create({
      ownerId,
      propertyId: property._id,
      tenantId,
      allocationId: latest._id,
      month,
      dueDate,
      rentAmount,
      previousBalance,
      lateFee,
      totalAmount,
      paidAmount: 0,
      balance: totalAmount,
      status: billStatus(totalAmount, 0, dueDate, property.graceDays, asOf),
    });
    created += 1;
    bills.push(bill);
  }

  res.status(201).json({
    success: true,
    message: `${created} bills generated, ${skipped} already existed`,
    created,
    skipped,
    bills,
  });
});

export const listBills = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId, month, status, asOf } = z
    .object({
      propertyId: z.string().min(1),
      month: monthSchema,
      status: z.enum(['pending', 'partial', 'paid', 'overdue']).optional(),
      asOf: z.coerce.date().default(() => new Date()),
    })
    .parse(req.query);

  const property = await findOwnedProperty(req, propertyId);
  const bills = await RentBill.find({
    ownerId: effectiveOwnerId(req),
    propertyId: property._id,
    month,
  }).sort({ status: 1, createdAt: 1 });

  for (const bill of bills) await refreshBill(bill, property, asOf);

  const tenants = await Tenant.find({ _id: { $in: bills.map((b) => b.tenantId) } });
  const allocations = await Allocation.find({
    _id: { $in: bills.map((b) => b.allocationId) },
  });
  const rooms = await Room.find({ _id: { $in: allocations.map((a) => a.roomId) } });
  const beds = await Bed.find({ _id: { $in: allocations.map((a) => a.bedId) } });
  const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));
  const allocationById = new Map(allocations.map((a) => [a._id.toString(), a]));
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const bedById = new Map(beds.map((b) => [b._id.toString(), b]));

  const enriched = bills.map((bill) => {
    const allocation = allocationById.get(bill.allocationId.toString());
    return {
      ...bill.toObject(),
      tenantName: tenantById.get(bill.tenantId.toString())?.name,
      tenantPhone: tenantById.get(bill.tenantId.toString())?.phone,
      roomNumber: allocation
        ? roomById.get(allocation.roomId.toString())?.roomNumber
        : undefined,
      bedLabel: allocation ? bedById.get(allocation.bedId.toString())?.label : undefined,
      totalPayable: bill.balance + bill.previousBalance,
    };
  });

  const visible = status ? enriched.filter((bill) => bill.status === status) : enriched;
  const summary = {
    totalBilled: bills.reduce((sum, bill) => sum + bill.totalAmount, 0),
    totalCollected: bills.reduce((sum, bill) => sum + bill.paidAmount, 0),
    totalPending: bills.reduce((sum, bill) => sum + bill.balance, 0),
    totalLateFee: bills.reduce((sum, bill) => sum + bill.lateFee, 0),
    overdueCount: bills.filter((bill) => bill.status === 'overdue').length,
    collectionPercent:
      bills.length === 0
        ? 0
        : Math.round(
            (bills.reduce((sum, bill) => sum + bill.paidAmount, 0) /
              Math.max(bills.reduce((sum, bill) => sum + bill.totalAmount, 0), 1)) *
              100,
          ),
  };

  res.json({ success: true, bills: visible, summary });
});

export const recordPayment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { amount, mode, paidAt, note } = z
    .object({
      amount: z.number().positive('Amount must be greater than zero').max(10000000),
      mode: z.enum(['cash', 'upi', 'bank', 'online']),
      paidAt: z.coerce.date().refine((date) => date.getTime() <= Date.now() + 24 * 60 * 60 * 1000, 'Payment date cannot be in the future').default(() => new Date()),
      note: z.string().trim().optional(),
    })
    .parse(req.body);

  const ownerId = effectiveOwnerId(req);
  const bill = await RentBill.findOne({ _id: req.params.billId, ownerId });
  if (!bill) throw new ApiError(404, 'Bill not found');
  const property = await findOwnedProperty(req, bill.propertyId.toString());
  await refreshBill(bill, property, paidAt);

  if (bill.balance <= 0) throw new ApiError(400, 'This bill is already fully paid');
  if (amount > bill.balance) {
    throw new ApiError(
      400,
      `Amount is more than the balance of Rs ${bill.balance.toLocaleString('en-IN')}`,
    );
  }

  const payment = await Payment.create({
    ownerId,
    propertyId: bill.propertyId,
    tenantId: bill.tenantId,
    billId: bill._id,
    amount,
    mode,
    paidAt,
    receiptNumber: `RCP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    note,
    recordedBy: req.user?.sub,
    status: 'completed',
  });

  bill.paidAmount += amount;
  bill.balance = Math.max(bill.totalAmount - bill.paidAmount, 0);
  bill.status = billStatus(
    bill.totalAmount,
    bill.paidAmount,
    bill.dueDate,
    property.graceDays,
    paidAt,
  );
  await bill.save();

  await logAudit(req, {
    action: 'payment.recorded',
    entity: 'Payment',
    entityId: payment._id.toString(),
    propertyId: bill.propertyId.toString(),
    details: `Rs ${amount.toLocaleString('en-IN')} ${mode} payment, receipt ${payment.receiptNumber}`,
  });

  res.status(201).json({ success: true, payment, bill });
});

export const listPayments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { billId, tenantId } = req.query;
  const filter: Record<string, unknown> = { ownerId: effectiveOwnerId(req) };
  if (typeof billId === 'string' && billId) filter.billId = billId;
  if (typeof tenantId === 'string' && tenantId) filter.tenantId = tenantId;
  const payments = await Payment.find(filter).sort({ paidAt: -1 });
  res.json({ success: true, payments });
});

/** Only the owner can reverse a payment, and a reason is compulsory (audit trail). */
export const reversePayment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { reason } = z
    .object({ reason: z.string().trim().min(3, 'Reversal reason is required') })
    .parse(req.body);

  const payment = await Payment.findOne({
    _id: req.params.paymentId,
    ownerId: effectiveOwnerId(req),
  });
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (payment.status === 'reversed') {
    throw new ApiError(400, 'This payment is already reversed');
  }

  const bill = await RentBill.findById(payment.billId);
  if (!bill) throw new ApiError(404, 'Bill not found');
  const property = await findOwnedProperty(req, bill.propertyId.toString());

  payment.status = 'reversed';
  payment.reversalReason = reason;
  payment.reversedBy = req.user?.sub as never;
  payment.reversedAt = new Date();
  await payment.save();

  bill.paidAmount = Math.max(bill.paidAmount - payment.amount, 0);
  if (bill.status === 'paid') bill.status = 'partial';
  await refreshBill(bill, property, new Date());

  await logAudit(req, {
    action: 'payment.reversed',
    entity: 'Payment',
    entityId: payment._id.toString(),
    propertyId: bill.propertyId.toString(),
    details: `Rs ${payment.amount.toLocaleString('en-IN')} payment reversed: ${reason}`,
  });

  res.json({ success: true, payment, bill });
});



export const downloadReceipt = asyncHandler(async (req: AuthRequest, res: Response) => {
  await sendReceiptPdf(res, req.params.paymentId, {
    ownerId: effectiveOwnerId(req),
  });
});
