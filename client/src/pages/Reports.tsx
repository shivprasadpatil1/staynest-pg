import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  downloadReport,
  getDashboard,
  listProperties,
  type ReportType,
} from '../lib/api';

function money(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export default function Reports() {
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', activePropertyId, month],
    queryFn: () => getDashboard(activePropertyId, month),
    enabled: Boolean(activePropertyId),
  });
  const data = dashboardQuery.data;

  async function download(type: ReportType, format: 'csv' | 'pdf') {
    setDownloading(`${type}-${format}`);
    setError('');
    try {
      await downloadReport(type, activePropertyId, month, format);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report download failed');
    } finally {
      setDownloading('');
    }
  }

  const reports: {
    type: ReportType;
    title: string;
    description: string;
    big: string;
  }[] = [
    {
      type: 'collection',
      title: 'Collection report',
      description: 'Complete record of billed, collected and pending rent',
      big: data ? `${data.billing.collectionPercent}% collected` : '—',
    },
    {
      type: 'pending-dues',
      title: 'Pending dues',
      description: 'Tenants with rent due, including older months',
      big: data ? `${money(data.billing.totalPending)} · ${data.billing.overdueCount} overdue` : '—',
    },
    {
      type: 'occupancy',
      title: 'Occupancy report',
      description: 'Occupied and vacant beds by room',
      big: data
        ? `${data.occupancy.occupancyPercent}% · ${data.occupancy.vacantBeds} vacant`
        : '—',
    },
    {
      type: 'expense-profit',
      title: 'Expense & profit',
      description: 'Expenses by category and monthly profit',
      big: data ? `${money(data.profit)} profit` : '—',
    },
    {
      type: 'tenants',
      title: 'Tenant list',
      description: 'Active, notice-period and former tenants',
      big: data ? `${data.tenants.active} active` : '—',
    },
    {
      type: 'settlements',
      title: 'Move-out settlements',
      description: 'Deposit refunds and final settlement records',
      big: 'Deposit records',
    },
  ];

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading reports…
      </p>
    );
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Reports</h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · Every report downloads as CSV or PDF`
              : 'Add a property from the Rooms page first'}
          </p>
        </div>
        {activeProperty && (
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-48 shrink-0 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-bold outline-none"
          />
        )}
      </header>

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

      {activeProperty && (
        <>
          <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {reports.map((report) => (
              <article
                key={report.type}
                className="rounded-3xl border border-line bg-card p-5"
              >
                <p className="font-display text-base font-extrabold">{report.title}</p>
                <p className="mt-1 text-xs text-muted">{report.description}</p>
                <p className="mt-3 font-display text-xl font-extrabold text-deep">
                  {report.big}
                </p>
                <div className="mt-4 flex gap-2">
                  {(['csv', 'pdf'] as const).map((format) => (
                    <button
                      key={format}
                      disabled={downloading === `${report.type}-${format}`}
                      onClick={() => void download(report.type, format)}
                      className="flex items-center gap-1.5 rounded-full bg-mint px-3.5 py-1.5 text-xs font-extrabold uppercase text-deep disabled:opacity-50"
                    >
                      <Download size={13} />
                      {downloading === `${report.type}-${format}` ? '…' : format}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </section>

          {data && data.occupancy.vacantBeds > 0 && (
            <div className="mt-3 rounded-3xl bg-mint p-5 text-sm text-deep">
              <b>Insight:</b> {data.occupancy.vacantBeds} beds are vacant and occupancy is{' '}
              {data.occupancy.occupancyPercent}% . Filling vacant beds will directly increase monthly
              collection — start by reminding overdue tenants from the pending dues report.
              
            </div>
          )}
        </>
      )}
    </div>
  );
}
