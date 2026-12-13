import type { Response } from 'express';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import { Property } from '../models/Property';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { Tenant } from '../models/Tenant';
import { Allocation } from '../models/Allocation';
import { RentBill } from '../models/RentBill';
import { Expense } from '../models/Expense';
import { ApiError, asyncHandler } from '../middleware/error';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';
import { monthEnd, monthStart } from '../utils/billing';

type Cell = string | number;

interface ReportData {
  title: string;
  columns: string[];
  rows: Cell[][];
  summary: Record<string, number>;
}

const reportTypeSchema = z.enum([
  'collection',
  'pending-dues',
  'occupancy',
  'expense-profit',
  'tenants',
  'settlements',
]);

function csvEscape(value: Cell): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(report: ReportData): string {
  return [
    report.columns.map(csvEscape).join(','),
    ...report.rows.map((row) => row.map(csvEscape).join(',')),
  ].join('\n');
}

async function buildReport(
  req: AuthRequest,
  type: z.infer<typeof reportTypeSchema>,
  propertyId: string,
  month: string,
): Promise<{ report: ReportData; propertyName: string }> {
  const ownerId = effectiveOwnerId(req);
  const property = await Property.findOne({ _id: propertyId, ownerId, isActive: true });
  if (!property) throw new ApiError(404, 'Property not found');

  const tenants = await Tenant.find({ ownerId, propertyId: property._id });
  const tenantById = new Map(tenants.map((t) => [t._id.toString(), t]));
  const allocations = await Allocation.find({ ownerId, propertyId: property._id });
  const rooms = await Room.find({ propertyId: property._id }).sort({
    floor: 1,
    roomNumber: 1,
  });
  const beds = await Bed.find({ propertyId: property._id });
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const bedById = new Map(beds.map((b) => [b._id.toString(), b]));
  const allocationById = new Map(allocations.map((a) => [a._id.toString(), a]));
  const activeAllocationByTenant = new Map(
    allocations
      .filter((a) => a.status === 'active')
      .map((a) => [a.tenantId.toString(), a]),
  );

  let report: ReportData;

  if (type === 'collection' || type === 'pending-dues') {
    const bills = await RentBill.find({
      ownerId,
      propertyId: property._id,
      ...(type === 'collection' ? { month } : { month: { $lte: month }, balance: { $gt: 0 } }),
    }).sort({ month: 1, createdAt: 1 });

    report = {
      title: type === 'collection' ? 'Collection Report' : 'Pending Dues Report',
      columns: [
        'Tenant',
        'Room',
        'Bed',
        'Month',
        'Rent',
        'Late Fee',
        'Total',
        'Paid',
        'Balance',
        'Status',
      ],
      rows: bills.map((bill) => {
        const allocation = allocationById.get(bill.allocationId.toString());
        return [
          tenantById.get(bill.tenantId.toString())?.name ?? '',
          allocation ? (roomById.get(allocation.roomId.toString())?.roomNumber ?? '') : '',
          allocation ? (bedById.get(allocation.bedId.toString())?.label ?? '') : '',
          bill.month,
          bill.rentAmount,
          bill.lateFee,
          bill.totalAmount,
          bill.paidAmount,
          bill.balance,
          bill.status,
        ];
      }),
      summary: {
        totalBilled: bills.reduce((sum, b) => sum + b.totalAmount, 0),
        totalCollected: bills.reduce((sum, b) => sum + b.paidAmount, 0),
        totalPending: bills.reduce((sum, b) => sum + b.balance, 0),
      },
    };
  } else if (type === 'occupancy') {
    report = {
      title: 'Occupancy Report',
      columns: ['Room', 'Floor', 'Sharing', 'Rent Per Bed', 'Occupied', 'Vacant', 'Maintenance'],
      rows: rooms.map((room) => {
        const roomBeds = beds.filter((bed) => bed.roomId.toString() === room._id.toString());
        return [
          room.roomNumber,
          room.floor,
          room.capacity,
          room.rentPerBed,
          roomBeds.filter((b) => b.status === 'occupied').length,
          roomBeds.filter((b) => b.status === 'vacant').length,
          roomBeds.filter((b) => b.status === 'maintenance').length,
        ];
      }),
      summary: {
        totalBeds: beds.length,
        occupiedBeds: beds.filter((b) => b.status === 'occupied').length,
        vacantBeds: beds.filter((b) => b.status === 'vacant').length,
        occupancyPercent:
          beds.length === 0
            ? 0
            : Math.round(
                (beds.filter((b) => b.status === 'occupied').length / beds.length) * 100,
              ),
      },
    };
  } else if (type === 'expense-profit') {
    const expenses = await Expense.find({
      ownerId,
      propertyId: property._id,
      date: { $gte: monthStart(month), $lte: monthEnd(month) },
    }).sort({ date: 1 });
    const bills = await RentBill.find({ ownerId, propertyId: property._id, month });
    const collected = bills.reduce((sum, b) => sum + b.paidAmount, 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const byCategory = expenses.reduce<Record<string, number>>((acc, expense) => {
      acc[expense.category] = (acc[expense.category] ?? 0) + expense.amount;
      return acc;
    }, {});

    report = {
      title: 'Expense & Profit Report',
      columns: ['Item', 'Amount'],
      rows: [
        ...Object.entries(byCategory).map(([category, amount]) => [
          `Expense: ${category}`,
          amount,
        ]),
        ['Total Expenses', totalExpenses],
        ['Collection', collected],
        ['Profit', collected - totalExpenses],
      ],
      summary: { collected, totalExpenses, profit: collected - totalExpenses },
    };
  } else if (type === 'tenants') {
    report = {
      title: 'Tenant List',
      columns: ['Name', 'Phone', 'Room', 'Bed', 'Monthly Rent', 'Deposit', 'Joining Date', 'Status'],
      rows: tenants.map((tenant) => {
        const allocation = activeAllocationByTenant.get(tenant._id.toString());
        return [
          tenant.name,
          tenant.phone,
          allocation ? (roomById.get(allocation.roomId.toString())?.roomNumber ?? '') : '',
          allocation ? (bedById.get(allocation.bedId.toString())?.label ?? '') : '',
          allocation?.monthlyRent ?? 0,
          tenant.depositAmount,
          tenant.joiningDate.toISOString().slice(0, 10),
          tenant.status,
        ];
      }),
      summary: {
        totalTenants: tenants.length,
        activeTenants: tenants.filter((t) => t.status === 'active').length,
      },
    };
  } else {
    const leftTenants = tenants.filter((t) => t.status === 'left');
    report = {
      title: 'Move-out Settlements',
      columns: ['Tenant', 'Phone', 'Deposit', 'Left Date', 'Settlement Status'],
      rows: leftTenants.map((tenant) => [
        tenant.name,
        tenant.phone,
        tenant.depositAmount,
        tenant.leftDate ? tenant.leftDate.toISOString().slice(0, 10) : '',
        'Pending calculation',
      ]),
      summary: {
        leftTenants: leftTenants.length,
        totalDeposit: leftTenants.reduce((sum, t) => sum + t.depositAmount, 0),
      },
    };
  }

  return { report, propertyName: property.name };
}

export const getReport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const type = reportTypeSchema.parse(req.params.type);
  const { propertyId, month, format } = z
    .object({
      propertyId: z.string().min(1),
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format')
        .default(() => new Date().toISOString().slice(0, 7)),
      format: z.enum(['json', 'csv', 'pdf']).default('json'),
    })
    .parse(req.query);

  const { report, propertyName } = await buildReport(req, type, propertyId, month);
  const filename = `staynest-${type}-${month}`;

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    res.send(toCsv(report));
    return;
  }

  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    doc.pipe(res);
    doc.fontSize(18).text(`StayNest — ${report.title}`);
    doc.fontSize(11).fillColor('#555555').text(`${propertyName} · ${month}`);
    doc.moveDown();
    doc.fillColor('#000000').fontSize(9);

    const usableWidth = doc.page.width - 80;
    const colWidth = usableWidth / report.columns.length;
    const drawRow = (row: Cell[], bold = false) => {
      if (doc.y > doc.page.height - 60) doc.addPage();
      const y = doc.y;
      row.forEach((cell, index) => {
        doc
          .font(bold ? 'Helvetica-Bold' : 'Helvetica')
          .text(String(cell), 40 + index * colWidth, y, {
            width: colWidth - 6,
            ellipsis: true,
          });
      });
      doc.y = y + 16;
    };

    drawRow(report.columns, true);
    report.rows.forEach((row) => drawRow(row));
    if (report.rows.length === 0) doc.text('No data for this period.');
    doc.end();
    return;
  }

  res.json({ success: true, report });
});
