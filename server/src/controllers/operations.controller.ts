import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { AuditLog } from '../models/AuditLog';
import { Notification } from '../models/Notification';
import { Settlement } from '../models/Settlement';
import { Tenant } from '../models/Tenant';
import { RentBill } from '../models/RentBill';
import { Payment } from '../models/Payment';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { runReminders } from '../services/reminders';
import { logAudit } from '../utils/audit';

export const runReminderJob = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { asOf } = z
    .object({ asOf: z.coerce.date().default(() => new Date()) })
    .parse(req.body ?? {});
  const result = await runReminders(effectiveOwnerId(req), asOf);
  res.json({
    success: true,
    message:
      result.created === 0
        ? 'Aaj koi naya reminder nahi bana'
        : `${result.created} reminders bane (${result.sent} email sent, ${result.queued} queued, ${result.skipped} skipped)`,
    result,
  });
});

export const listNotifications = asyncHandler(async (req: AuthRequest, res: Response) => {
  const notifications = await Notification.find({
    ownerId: effectiveOwnerId(req),
  })
    .sort({ createdAt: -1 })
    .limit(50);
  const tenants = await Tenant.find({
    _id: { $in: notifications.map((n) => n.tenantId) },
  });
  const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));
  res.json({
    success: true,
    notifications: notifications.map((notification) => ({
      ...notification.toObject(),
      tenantName: tenantById.get(notification.tenantId.toString())?.name,
    })),
  });
});

export const listAuditLogs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { propertyId } = req.query;
  const filter: Record<string, unknown> = { ownerId: effectiveOwnerId(req) };
  if (typeof propertyId === 'string' && propertyId) filter.propertyId = propertyId;
  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(50);
  res.json({ success: true, logs });
});

async function settlementPreview(req: AuthRequest, tenantId: string) {
  const tenant = await Tenant.findOne({ _id: tenantId, ownerId: effectiveOwnerId(req) });
  if (!tenant) throw new ApiError(404, 'Tenant not found');
  const pendingBills = await RentBill.find({ tenantId: tenant._id, balance: { $gt: 0 } }).sort({
    month: 1,
  });
  const pendingRent = pendingBills.reduce((sum, bill) => sum + bill.balance, 0);
  const existing = await Settlement.findOne({ tenantId: tenant._id });
  return { tenant, pendingBills, pendingRent, existing };
}

export const getSettlement = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { tenant, pendingRent, existing } = await settlementPreview(req, req.params.id);
  res.json({
    success: true,
    preview: {
      tenantName: tenant.name,
      status: tenant.status,
      depositAmount: tenant.depositAmount,
      pendingRent,
      refundIfNoCharges: Math.max(tenant.depositAmount - pendingRent, 0),
      payableIfNoCharges: Math.max(pendingRent - tenant.depositAmount, 0),
    },
    settlement: existing,
  });
});

/**
 * Final hisaab: pending rent + damage + other charges deposit se katte hain.
 * Deposit se pending rent clear karne par bills par 'deposit' payment record banta hai.
 */
export const completeSettlement = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { damageCharges, otherCharges, note } = z
    .object({
      damageCharges: z.number().min(0).default(0),
      otherCharges: z.number().min(0).default(0),
      note: z.string().trim().optional(),
    })
    .parse(req.body ?? {});

  const { tenant, pendingBills, pendingRent, existing } = await settlementPreview(
    req,
    req.params.id,
  );
  if (tenant.status !== 'left') {
    throw new ApiError(400, 'Settlement sirf move-out ke baad hota hai');
  }
  if (existing) throw new ApiError(409, 'Settlement already completed hai');

  const totalDeductions = pendingRent + damageCharges + otherCharges;
  const refundAmount = Math.max(tenant.depositAmount - totalDeductions, 0);
  const payableAmount = Math.max(totalDeductions - tenant.depositAmount, 0);

  // Apply deposit to oldest pending bills first.
  let depositLeft = tenant.depositAmount;
  for (const bill of pendingBills) {
    if (depositLeft <= 0) break;
    const applied = Math.min(depositLeft, bill.balance);
    await Payment.create({
      ownerId: effectiveOwnerId(req),
      propertyId: bill.propertyId,
      tenantId: tenant._id,
      billId: bill._id,
      amount: applied,
      mode: 'deposit',
      paidAt: new Date(),
      receiptNumber: `RCP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      note: 'Security deposit adjustment',
      recordedBy: req.user?.sub,
      status: 'completed',
    });
    bill.paidAmount += applied;
    bill.balance = Math.max(bill.totalAmount - bill.paidAmount, 0);
    bill.status = bill.balance === 0 ? 'paid' : 'partial';
    await bill.save();
    depositLeft -= applied;
  }

  const settlement = await Settlement.create({
    ownerId: effectiveOwnerId(req),
    propertyId: tenant.propertyId,
    tenantId: tenant._id,
    depositAmount: tenant.depositAmount,
    pendingRent,
    damageCharges,
    otherCharges,
    totalDeductions,
    refundAmount,
    payableAmount,
    status: 'completed',
    note,
    completedBy: req.user?.sub,
    completedAt: new Date(),
  });

  await logAudit(req, {
    action: 'settlement.completed',
    entity: 'Settlement',
    entityId: settlement._id.toString(),
    propertyId: tenant.propertyId.toString(),
    details: `${tenant.name} settlement: deposit Rs ${tenant.depositAmount}, deductions Rs ${totalDeductions}, refund Rs ${refundAmount}, payable Rs ${payableAmount}`,
  });

  res.status(201).json({
    success: true,
    message:
      refundAmount > 0
        ? `Tenant ko Rs ${refundAmount.toLocaleString('en-IN')} refund karna hai`
        : payableAmount > 0
          ? `Tenant se Rs ${payableAmount.toLocaleString('en-IN')} aur lena hai`
          : 'Hisaab barabar, kuch lena-dena nahi',
    settlement,
  });
});
