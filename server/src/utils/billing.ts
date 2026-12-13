export type BillStatus = 'pending' | 'partial' | 'paid' | 'overdue';

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseMonth(month: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new Error('Month must be in YYYY-MM format');
  return { year: Number(match[1]), monthIndex: Number(match[2]) - 1 };
}

export function monthStart(month: string): Date {
  const { year, monthIndex } = parseMonth(month);
  return new Date(Date.UTC(year, monthIndex, 1));
}

export function monthEnd(month: string): Date {
  const { year, monthIndex } = parseMonth(month);
  return new Date(Date.UTC(year, monthIndex + 1, 0));
}

export function daysInMonth(month: string): number {
  return monthEnd(month).getUTCDate();
}

export function dueDateFor(month: string, rentDueDay: number): Date {
  const { year, monthIndex } = parseMonth(month);
  const day = Math.min(rentDueDay, daysInMonth(month));
  return new Date(Date.UTC(year, monthIndex, day));
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Rent for the part of the month the tenant actually stayed.
 * Full month stay = full rent. Joined on 16th of a 31-day month = 16/31 rent.
 */
export function proratedRent(
  monthlyRent: number,
  month: string,
  stayStart: Date,
  stayEnd?: Date,
): number {
  const start = monthStart(month);
  const end = monthEnd(month);
  const from = startOfUtcDay(stayStart) > start ? startOfUtcDay(stayStart) : start;
  const to =
    stayEnd && startOfUtcDay(stayEnd) < end ? startOfUtcDay(stayEnd) : end;
  if (to < from) return 0;
  const stayedDays = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
  return Math.round((monthlyRent * stayedDays) / daysInMonth(month));
}

/** Late fee starts only after the grace period, capped at one month's rent. */
export function calculateLateFee(
  dueDate: Date,
  graceDays: number,
  lateFeePerDay: number,
  asOf: Date,
  rentAmount: number,
): number {
  const graceEnd = startOfUtcDay(dueDate).getTime() + graceDays * DAY_MS;
  const lateDays = Math.floor((startOfUtcDay(asOf).getTime() - graceEnd) / DAY_MS);
  if (lateDays <= 0) return 0;
  return Math.min(lateDays * lateFeePerDay, rentAmount);
}

export function billStatus(
  totalAmount: number,
  paidAmount: number,
  dueDate: Date,
  graceDays: number,
  asOf: Date,
): BillStatus {
  if (paidAmount >= totalAmount) return 'paid';
  const graceEnd = startOfUtcDay(dueDate).getTime() + graceDays * DAY_MS;
  if (startOfUtcDay(asOf).getTime() > graceEnd) return 'overdue';
  if (paidAmount > 0) return 'partial';
  return 'pending';
}
