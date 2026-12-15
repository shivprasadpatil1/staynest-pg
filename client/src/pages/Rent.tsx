import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReceiptIndianRupee, Search } from 'lucide-react';
import {
  downloadReceipt,
  generateBills,
  listBills,
  listProperties,
  recordPayment,
  type BillStatus,
  type PaymentMode,
  type RentBill,
} from '../lib/api';

const STATUS_STYLES: Record<BillStatus, string> = {
  paid: 'bg-mint text-deep',
  partial: 'bg-amber-soft text-amber-ink',
  pending: 'bg-[#EFECE3] text-muted',
  overdue: 'bg-rose-soft text-rose-ink',
};

const STATUS_LABELS: Record<BillStatus, string> = {
  paid: 'Paid',
  partial: 'Partial',
  pending: 'Pending',
  overdue: 'Overdue',
};

function money(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default function Rent() {
  const queryClient = useQueryClient();
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [month, setMonth] = useState(currentMonth());
  const [statusFilter, setStatusFilter] = useState<BillStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [payingBillId, setPayingBillId] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('upi');
  const [message, setMessage] = useState('');
  const [lastPayment, setLastPayment] = useState<{ id: string; receipt: string } | null>(null);
  const [error, setError] = useState('');

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const billsQuery = useQuery({
    queryKey: ['bills', activePropertyId, month],
    queryFn: () => listBills(activePropertyId, month),
    enabled: Boolean(activePropertyId),
  });
  const bills = billsQuery.data?.bills ?? [];
  const summary = billsQuery.data?.summary;

  const visibleBills = useMemo(
    () =>
      bills.filter((bill) => {
        const matchesStatus = statusFilter === 'all' || bill.status === statusFilter;
        const term = search.trim().toLowerCase();
        const matchesSearch =
          !term ||
          bill.tenantName?.toLowerCase().includes(term) ||
          bill.roomNumber?.toLowerCase().includes(term);
        return matchesStatus && matchesSearch;
      }),
    [bills, statusFilter, search],
  );

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['bills', activePropertyId, month] });
  }

  function onError(err: unknown) {
    setError(err instanceof Error ? err.message : 'Something went wrong');
    setMessage('');
  }

  const generateMutation = useMutation({
    mutationFn: () => generateBills(activePropertyId, month),
    onSuccess: (data) => {
      setMessage(
        data.created > 0
          ? `${data.created} bills created${data.skipped ? `, ${data.skipped} already existed` : ''}.`
          : 'Bills for this month already exist, so no duplicates were created.',
      );
      setError('');
      refresh();
    },
    onError,
  });

  const paymentMutation = useMutation({
    mutationFn: (bill: RentBill) =>
      recordPayment(bill._id, Number(amount), mode),
    onSuccess: (data) => {
      setMessage(`Payment recorded. Receipt: ${data.payment.receiptNumber}`);
      setLastPayment({ id: data.payment._id, receipt: data.payment.receiptNumber });
      setError('');
      setPayingBillId('');
      setAmount('');
      refresh();
    },
    onError,
  });

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading rent bills…
      </p>
    );
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            Rent &amp; Payments
          </h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · Due date ${activeProperty.rentDueDay}th · Grace ${activeProperty.graceDays} days · Late fee ₹${activeProperty.lateFeePerDay}/day`
              : 'Add a property from the Rooms page first'}
          </p>
        </div>
        {activeProperty && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-48 shrink-0 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-bold outline-none"
            />
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="flex items-center gap-1.5 rounded-full bg-deep px-4 py-2.5 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              <ReceiptIndianRupee size={16} />
              {generateMutation.isPending ? 'Generating…' : 'Generate bills'}
            </button>
          </div>
        )}
      </header>

      {message && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-mint px-4 py-3">
          <p className="text-sm font-semibold text-deep">{message}</p>
          {lastPayment && (
            <button
              onClick={() =>
                void downloadReceipt(lastPayment.id, lastPayment.receipt).catch((err) =>
                  setError(err instanceof Error ? err.message : 'Receipt failed'),
                )
              }
              className="rounded-full bg-deep px-4 py-1.5 text-xs font-extrabold text-cream"
            >
              Download receipt PDF
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="mt-4 rounded-xl bg-rose-soft px-4 py-3 text-sm font-semibold text-rose-ink">
          {error}
        </p>
      )}

      {properties.length > 1 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {properties.map((property) => (
            <button
              key={property._id}
              onClick={() => setSelectedPropertyId(property._id)}
              className={`rounded-full px-4 py-2 text-sm font-extrabold ${
                property._id === activePropertyId
                  ? 'bg-deep text-cream'
                  : 'border border-line bg-card text-muted'
              }`}
            >
              {property.name}
            </button>
          ))}
        </div>
      )}

      {activeProperty && summary && (
        <section className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              label: 'Total billed',
              value: money(summary.totalBilled),
              hint: `${bills.length} bills`,
            },
            {
              label: 'Collected',
              value: money(summary.totalCollected),
              hint: `${summary.collectionPercent}% collection`,
            },
            {
              label: 'Pending',
              value: money(summary.totalPending),
              hint: `${summary.overdueCount} overdue`,
            },
            {
              label: 'Late fee',
              value: money(summary.totalLateFee),
              hint: 'After the grace period',
            },
          ].map((kpi) => (
            <article key={kpi.label} className="rounded-2xl border border-line bg-card p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                {kpi.label}
              </p>
              <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-xs text-muted">{kpi.hint}</p>
            </article>
          ))}
        </section>
      )}

      {activeProperty && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <label className="flex min-w-52 flex-1 items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm text-muted sm:max-w-xs">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by tenant or room"
                className="w-full bg-transparent font-medium text-ink outline-none"
              />
            </label>
            {(
              [
                ['all', 'All'],
                ['pending', 'Pending'],
                ['partial', 'Partial'],
                ['overdue', 'Overdue'],
                ['paid', 'Paid'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setStatusFilter(value)}
                className={`rounded-full px-3.5 py-2 text-xs font-extrabold ${
                  statusFilter === value
                    ? 'bg-mint text-deep'
                    : 'border border-line bg-card text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {billsQuery.isLoading ? (
            <p className="py-14 text-center text-sm font-semibold text-muted">
              Loading bills…
            </p>
          ) : visibleBills.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-line bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-extrabold">No bills for this month</p>
              <p className="mt-1 text-sm text-muted">
                Use “Generate bills” above — a bill will be created for every active tenant.
                Tenants who join mid-month are charged pro-rata rent.
              </p>
            </div>
          ) : (
            <section className="mt-5 rounded-3xl border border-line bg-card px-5 py-2">
              <div className="divide-y divide-line">
                {visibleBills.map((bill) => (
                  <article key={bill._id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-display font-extrabold">
                          {bill.tenantName ?? 'Tenant'}
                          <span className="ml-2 text-xs font-semibold text-muted">
                            Room {bill.roomNumber} · Bed {bill.bedLabel}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          Rent {money(bill.rentAmount)}
                          {bill.previousBalance > 0 &&
                            ` · Previous balance ${money(bill.previousBalance)}`}
                          {bill.lateFee > 0 && ` · Late fee ${money(bill.lateFee)}`}
                          {bill.paidAmount > 0 && ` · Paid ${money(bill.paidAmount)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="font-display text-lg font-extrabold">
                            {money(bill.balance)}
                          </p>
                          <p className="text-[11px] text-muted">
                            {bill.previousBalance > 0
                              ? `Total payable ${money(bill.totalPayable)}`
                              : 'balance'}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_STYLES[bill.status]}`}
                        >
                          {STATUS_LABELS[bill.status]}
                        </span>
                        {bill.balance > 0 && bill.tenantPhone && (
                          <a
                            href={`https://wa.me/91${bill.tenantPhone}?text=${encodeURIComponent(
                              `Hello ${bill.tenantName ?? ''}, your rent of Rs ${bill.totalPayable.toLocaleString('en-IN')} for ${activeProperty?.name ?? 'the PG'} is ${bill.status === 'overdue' ? 'overdue' : 'due'}. Please make the payment on time. Thank you.`,
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-[#25D366] px-4 py-2 text-xs font-extrabold text-white"
                          >
                            WhatsApp
                          </a>
                        )}
                        {bill.balance > 0 && (
                          <button
                            onClick={() => {
                              setPayingBillId(payingBillId === bill._id ? '' : bill._id);
                              setAmount(String(bill.balance));
                            }}
                            className="rounded-full bg-deep px-4 py-2 text-xs font-extrabold text-cream"
                          >
                            Record payment
                          </button>
                        )}
                      </div>
                    </div>

                    {payingBillId === bill._id && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-cream p-3">
                        <input
                          type="number"
                          min={1}
                          max={bill.balance}
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="Amount"
                          className="w-36 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm font-bold outline-none"
                        />
                        <select
                          value={mode}
                          onChange={(e) => setMode(e.target.value as PaymentMode)}
                          className="rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm font-bold outline-none"
                        >
                          <option value="upi">UPI</option>
                          <option value="cash">Cash</option>
                          <option value="bank">Bank transfer</option>
                          <option value="online">Online</option>
                        </select>
                        <button
                          disabled={
                            !amount ||
                            Number(amount) <= 0 ||
                            paymentMutation.isPending
                          }
                          onClick={() => paymentMutation.mutate(bill)}
                          className="rounded-full bg-deep px-4 py-2.5 text-sm font-extrabold text-cream disabled:opacity-50"
                        >
                          {paymentMutation.isPending
                            ? 'Saving…'
                            : Number(amount) < bill.balance
                              ? 'Save partial payment'
                              : 'Save full payment'}
                        </button>
                        <span className="text-xs text-muted">
                          An amount below the balance is a partial payment; the rest
                          carries to the next bill.
                        </span>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
