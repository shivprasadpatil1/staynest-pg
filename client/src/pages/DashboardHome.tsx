import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, ReceiptIndianRupee, Users } from 'lucide-react';
import { getDashboard, listProperties } from '../lib/api';
import type { PageKey } from './Dashboard';

function money(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function monthLabel(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-IN', {
    month: 'short',
    timeZone: 'UTC',
  });
}

export default function DashboardHome({
  userName,
  onNavigate,
}: {
  userName?: string;
  onNavigate: (page: PageKey) => void;
}) {
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', activePropertyId, month],
    queryFn: () => getDashboard(activePropertyId, month),
    enabled: Boolean(activePropertyId),
  });
  const data = dashboardQuery.data;

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Dashboard load ho raha hai…
      </p>
    );
  }

  if (!activePropertyId) {
    return (
      <div className="rounded-3xl border border-dashed border-line bg-card px-6 py-16 text-center">
        <p className="font-display text-2xl font-extrabold tracking-tight">
          Welcome to StayNest{userName ? `, ${userName.split(' ')[0]}` : ''}
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Dashboard real data se chalega. Pehle apna PG property aur rooms add karo,
          phir tenants aur rent — sab numbers yahan khud aa jayenge.
        </p>
        <button
          onClick={() => onNavigate('rooms')}
          className="mt-6 rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream"
        >
          Pehla property add karo
        </button>
      </div>
    );
  }

  const maxCollection = Math.max(
    ...(data?.monthlyCollection.map((item) => item.amount) ?? [1]),
    1,
  );

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            Good evening{userName ? `, ${userName.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {data
              ? `${data.property.name} · ${data.property.area}, ${data.property.city}`
              : 'Loading…'}
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-full border border-line bg-card px-4 py-2.5 text-sm font-bold outline-none"
        />
      </header>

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

      {dashboardQuery.isLoading || !data ? (
        <p className="py-14 text-center text-sm font-semibold text-muted">
          Numbers load ho rahe hain…
        </p>
      ) : (
        <>
          <section className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              {
                label: 'Collection',
                value: money(data.billing.totalCollected),
                hint: `${data.billing.collectionPercent}% collected`,
              },
              {
                label: 'Pending',
                value: money(data.billing.totalPending),
                hint: `${data.billing.overdueCount} overdue`,
              },
              {
                label: 'Occupancy',
                value: `${data.occupancy.occupancyPercent}%`,
                hint: `${data.occupancy.occupiedBeds} of ${data.occupancy.totalBeds} beds full`,
              },
              {
                label: 'Profit',
                value: money(data.profit),
                hint: `After ${money(data.expenses.total)} expenses`,
              },
            ].map((kpi) => (
              <article
                key={kpi.label}
                className="rounded-2xl border border-line bg-card p-4"
              >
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

          <section className="mt-3 grid gap-3 lg:grid-cols-2">
            <article className="rounded-2xl border border-line bg-card p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Monthly collection
              </p>
              <div className="mt-5 flex h-28 items-end gap-3">
                {data.monthlyCollection.map((item) => (
                  <div
                    key={item.month}
                    className="flex flex-1 flex-col items-center gap-2"
                    title={`${monthLabel(item.month)}: ${money(item.amount)}`}
                  >
                    <div
                      className={`w-full max-w-9 rounded-t-lg ${
                        item.month === month ? 'bg-sage' : 'bg-mint'
                      }`}
                      style={{
                        height: Math.max(
                          Math.round((item.amount / maxCollection) * 92),
                          4,
                        ),
                      }}
                    />
                    <span className="text-[11px] font-semibold text-muted">
                      {monthLabel(item.month)}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-2xl border border-line bg-card p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Needs attention
              </p>
              <div className="mt-2 divide-y divide-line">
                {data.attention.map((item, index) => (
                  <div
                    key={`${item.tenantName}-${index}`}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-extrabold">{item.tenantName}</p>
                      <p className="text-xs text-muted">Rent overdue</p>
                    </div>
                    <span className="rounded-full bg-rose-soft px-3 py-1 text-xs font-extrabold text-rose-ink">
                      {money(item.balance)}
                    </span>
                  </div>
                ))}
                {data.occupancy.vacantBeds > 0 && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-extrabold">
                        {data.occupancy.vacantBeds} beds vacant
                      </p>
                      <p className="text-xs text-muted">
                        {data.tenants.active} active tenants
                        {data.tenants.notice > 0 &&
                          ` · ${data.tenants.notice} on notice`}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-extrabold text-amber-ink">
                      Fill now
                    </span>
                  </div>
                )}
                {data.complaints.open > 0 && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-extrabold">
                        {data.complaints.open} complaints open
                      </p>
                      <p className="text-xs text-muted">Solve karna baki hai</p>
                    </div>
                    <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-extrabold text-amber-ink">
                      View
                    </span>
                  </div>
                )}
                {data.attention.length === 0 &&
                  data.occupancy.vacantBeds === 0 &&
                  data.complaints.open === 0 && (
                  <p className="py-4 text-sm font-semibold text-deep">
                    Sab theek hai — koi overdue rent nahi, saare beds full hain.
                  </p>
                )}
              </div>
            </article>
          </section>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate('tenants')}
              className="flex items-center gap-2 rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream"
            >
              <Users size={17} /> Add tenant
            </button>
            <button
              onClick={() => onNavigate('rent')}
              className="flex items-center gap-2 rounded-full bg-mint px-5 py-3 font-display text-sm font-extrabold text-deep"
            >
              <ReceiptIndianRupee size={17} /> Rent bills
            </button>
            <button
              onClick={() => onNavigate('rooms')}
              className="flex items-center gap-2 rounded-full border border-line bg-card px-5 py-3 font-display text-sm font-extrabold text-muted"
            >
              <BedDouble size={17} /> Rooms &amp; beds
            </button>
          </div>
        </>
      )}
    </div>
  );
}
