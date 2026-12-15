import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import { Payment } from '../models/Payment';
import { Tenant } from '../models/Tenant';
import { Property } from '../models/Property';
import { RentBill } from '../models/RentBill';
import { Allocation } from '../models/Allocation';
import { Room } from '../models/Room';
import { Bed } from '../models/Bed';
import { ApiError } from '../middleware/error';

function money(amount: number): string {
  return `Rs ${amount.toLocaleString('en-IN')}`;
}

/** Payment receipt PDF — owner/manager apne property ki, tenant sirf apni. */
export async function sendReceiptPdf(
  res: Response,
  paymentId: string,
  scope: { ownerId?: string; tenantUserId?: string },
): Promise<void> {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new ApiError(404, 'Payment not found');
  if (scope.ownerId && payment.ownerId.toString() !== scope.ownerId) {
    throw new ApiError(404, 'Payment not found');
  }

  const tenant = await Tenant.findById(payment.tenantId);
  if (scope.tenantUserId && tenant?.userId?.toString() !== scope.tenantUserId) {
    throw new ApiError(403, 'This receipt does not belong to you');
  }

  const [property, bill, allocation] = await Promise.all([
    Property.findById(payment.propertyId),
    RentBill.findById(payment.billId),
    Allocation.findOne({ tenantId: payment.tenantId, status: 'active' }),
  ]);
  const room = allocation ? await Room.findById(allocation.roomId) : null;
  const bed = allocation ? await Bed.findById(allocation.bedId) : null;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="receipt-${payment.receiptNumber}.pdf"`,
  );

  const doc = new PDFDocument({ margin: 48, size: 'A5' });
  doc.pipe(res);

  doc.fontSize(20).font('Helvetica-Bold').text('StayNest');
  doc
    .fontSize(11)
    .font('Helvetica')
    .fillColor('#555555')
    .text(
      property
        ? `${property.name} · ${property.area}, ${property.city}`
        : 'PG / Hostel Management',
    );
  doc.moveDown(0.5);
  doc
    .strokeColor('#2F4A3C')
    .lineWidth(2)
    .moveTo(48, doc.y)
    .lineTo(doc.page.width - 48, doc.y)
    .stroke();
  doc.moveDown();

  doc.fillColor('#000000').fontSize(15).font('Helvetica-Bold').text('Rent Receipt');
  doc.moveDown(0.5);

  const rows: [string, string][] = [
    ['Receipt No.', payment.receiptNumber],
    [
      'Date',
      payment.paidAt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    ],
    ['Received from', tenant?.name ?? '-'],
    [
      'Room',
      room ? `Room ${room.roomNumber}${bed ? ` · Bed ${bed.label}` : ''}` : '-',
    ],
    ['Rent month', bill?.month ?? '-'],
    ['Payment mode', payment.mode.toUpperCase()],
    ['Status', payment.status],
  ];
  doc.fontSize(11);
  for (const [label, value] of rows) {
    const y = doc.y;
    doc.font('Helvetica').fillColor('#555555').text(label, 48, y, { width: 130 });
    doc.font('Helvetica-Bold').fillColor('#000000').text(value, 185, y);
    doc.y = y + 20;
  }

  doc.moveDown(0.5);
  doc
    .strokeColor('#D8D2C4')
    .lineWidth(1)
    .moveTo(48, doc.y)
    .lineTo(doc.page.width - 48, doc.y)
    .stroke();
  doc.moveDown();

  doc.fontSize(13).font('Helvetica').text('Amount received', 48, doc.y, { width: 180 });
  doc
    .font('Helvetica-Bold')
    .fontSize(18)
    .text(money(payment.amount), 240, doc.y - 20, { align: 'right' });
  doc.moveDown();
  if (bill) {
    doc
      .fontSize(11)
      .font('Helvetica')
      .fillColor('#555555')
      .text(`Bill balance after this payment: ${money(bill.balance)}`);
  }
  doc.moveDown(2);
  doc
    .fontSize(10)
    .fillColor('#555555')
    .text('This is a computer-generated receipt and does not need a signature.');

  doc.end();
}
