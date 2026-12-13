import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { Property } from '../models/Property';
import { RentBill } from '../models/RentBill';
import { Tenant } from '../models/Tenant';
import { Notification, type ReminderType } from '../models/Notification';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function reminderTypeFor(
  dueDate: Date,
  graceDays: number,
  settings: { beforeDue: boolean; onDue: boolean; overdue: boolean },
  asOf: Date,
): ReminderType | null {
  const diffDays = Math.round(
    (startOfUtcDay(dueDate).getTime() - startOfUtcDay(asOf).getTime()) / DAY_MS,
  );
  if (diffDays === 3 && settings.beforeDue) return 'before_due';
  if (diffDays === 0 && settings.onDue) return 'on_due';
  if (diffDays < -graceDays && settings.overdue) return 'overdue';
  return null;
}

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) return false;
  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: env.smtpUser, pass: env.smtpPass },
  });
  await transporter.sendMail({ from: env.mailFrom, to, subject, text });
  return true;
}

export interface ReminderRunResult {
  checked: number;
  created: number;
  sent: number;
  queued: number;
  skipped: number;
  duplicates: number;
}

/**
 * Creates reminder notifications for unpaid bills.
 * Without SMTP configured they stay 'queued' (visible in-app) instead of
 * pretending an email was sent.
 */
export async function runReminders(
  ownerId: string,
  asOf: Date = new Date(),
): Promise<ReminderRunResult> {
  await Notification.init();
  const bills = await RentBill.find({ ownerId, balance: { $gt: 0 } });
  const properties = await Property.find({
    _id: { $in: bills.map((b) => b.propertyId) },
  });
  const tenants = await Tenant.find({ _id: { $in: bills.map((b) => b.tenantId) } });
  const propertyById = new Map(properties.map((p) => [p._id.toString(), p]));
  const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));

  const result: ReminderRunResult = {
    checked: bills.length,
    created: 0,
    sent: 0,
    queued: 0,
    skipped: 0,
    duplicates: 0,
  };
  const dayKey = asOf.toISOString().slice(0, 10);

  for (const bill of bills) {
    const property = propertyById.get(bill.propertyId.toString());
    const tenant = tenantById.get(bill.tenantId.toString());
    if (!property || !tenant || tenant.status === 'left') continue;

    const type = reminderTypeFor(
      bill.dueDate,
      property.graceDays,
      property.reminderSettings,
      asOf,
    );
    if (!type) continue;

    const totalPayable = bill.balance + bill.previousBalance;
    const subject =
      type === 'before_due'
        ? `Rent reminder: Rs ${totalPayable.toLocaleString('en-IN')} due on ${bill.dueDate.toISOString().slice(0, 10)}`
        : type === 'on_due'
          ? `Rent due today: Rs ${totalPayable.toLocaleString('en-IN')}`
          : `Rent overdue: Rs ${totalPayable.toLocaleString('en-IN')} pending`;
    const message = `Namaste ${tenant.name}, ${property.name} ka rent Rs ${totalPayable.toLocaleString('en-IN')} ${
      type === 'overdue' ? 'overdue hai' : 'due hai'
    }. Kripya samay par payment kar dein. Dhanyavaad.`;

    let notification;
    try {
      notification = await Notification.create({
        ownerId,
        propertyId: property._id,
        tenantId: tenant._id,
        billId: bill._id,
        type,
        channel: 'email',
        recipientEmail: tenant.email,
        subject,
        message,
        status: tenant.email ? 'queued' : 'skipped',
        dedupeKey: `${bill._id.toString()}:${type}:${dayKey}`,
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        result.duplicates += 1;
        continue;
      }
      throw error;
    }

    result.created += 1;
    if (!tenant.email) {
      result.skipped += 1;
      continue;
    }

    try {
      const sent = await sendEmail(tenant.email, subject, message);
      if (sent) {
        notification.status = 'sent';
        notification.sentAt = new Date();
        await notification.save();
        result.sent += 1;
      } else {
        result.queued += 1;
      }
    } catch (error) {
      console.error('Reminder email failed', error);
      notification.status = 'failed';
      await notification.save();
      result.skipped += 1;
    }
  }

  return result;
}

/** Daily reminder job. Runs once a day while the server is up. */
export function startReminderJob(): void {
  const runAll = async () => {
    try {
      const owners = await Property.distinct('ownerId', { isActive: true });
      for (const ownerId of owners) {
        await runReminders(ownerId.toString());
      }
    } catch (error) {
      console.error('Reminder job failed', error);
    }
  };
  setInterval(runAll, 24 * 60 * 60 * 1000);
}
