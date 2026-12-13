import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, LogOut, Pin, UtensilsCrossed } from 'lucide-react';
import {
  createPortalComplaint,
  downloadReceipt,
  getPortal,
  type ComplaintCategory,
} from '../lib/api';
import { useAuthStore } from '../store/auth';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function money(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export default function TenantPortal() {
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('other');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const portalQuery = useQuery({ queryKey: ['portal'], queryFn: getPortal });
  const data = portalQuery.data;

  const complaintMutation = useMutation({
    mutationFn: () => createPortalComplaint({ title, category, priority }),
    onSuccess: () => {
      setTitle('');
      setMessage('Complaint mil gayi, team jald dekhegi.');
      setError('');
      void queryClient.invalidateQueries({ queryKey: ['portal'] });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  function handleLogout() {
    logout();
  }

  function submitComplaint(event: FormEvent) {
    event.preventDefault();
    complaintMutation.mutate();
  }

  if (portalQuery.isLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream font-body text-deep">
        <p className="text-sm font-semibold text-muted">Loading your portal…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream px-4 font-body text-deep">
        <div className="max-w-sm rounded-3xl border border-line bg-card p-6 text-center">
          <p className="font-display text-lg font-extrabold">Portal load nahi hua</p>
          <p className="mt-2 text-sm text-muted">
            {portalQuery.error instanceof Error
              ? portalQuery.error.message
              : 'Owner se apna tenant profile link karwao.'}
          </p>
          <button
            onClick={handleLogout}
            className="mt-4 rounded-full bg-deep px-5 py-2.5 text-sm font-extrabold text-cream"
          >
            Logout
          </button>
        </div>
      </main>
    );
  }

  const todayIndex = (new Date().getDay() + 6) % 7;
  const todayMenu = data.messMenu.find((day) => day.dayOfWeek === todayIndex);

  return (
    <main className="min-h-screen bg-cream font-body text-ink">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-deep text-cream">
              <BedDouble size={21} />
            </span>
            <div>
              <p className="font-display text-xl font-extrabold">StayNest</p>
              <p className="text-xs text-muted">
                {data.property
                  ? `${data.property.name} · ${data.property.area}, ${data.property.city}`
                  : 'Tenant portal'}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-bold text-muted"
          >
            <LogOut size={15} /> Logout
          </button>
        </header>

        <h1 className="mt-8 font-display text-3xl font-extrabold tracking-tight">
          Namaste, {data.tenant.name.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {data.room
            ? `Room ${data.room.roomNumber} · Bed ${data.bed?.label ?? ''} · Monthly rent ${money(data.monthlyRent)}`
            : 'Room allocation pending hai'}
        </p>

        {error && (
          <p className="mt-4 rounded-xl bg-rose-soft px-4 py-3 text-sm font-semibold text-rose-ink">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-4 rounded-xl bg-mint px-4 py-3 text-sm font-semibold text-deep">
            {message}
          </p>
        )}

        <section className="mt-6 grid gap-3 lg:grid-cols-3">
          <article className="rounded-3xl bg-deep p-6 text-cream lg:col-span-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-mint">
              Total payable
            </p>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {money(data.totalPayable)}
            </p>
            {data.currentBill ? (
              <p className="mt-2 text-sm text-mint">
                {data.currentBill.month} bill · {data.currentBill.status} · Due{' '}
                {new Date(data.currentBill.dueDate).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                })}
              </p>
            ) : (
              <p className="mt-2 text-sm text-mint">Abhi koi bill nahi bana</p>
            )}
            <p className="mt-4 text-xs text-mint">
              Security deposit: {money(data.tenant.depositAmount)}
            </p>
          </article>

          <article className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Payment history
            </p>
            <div className="mt-2 divide-y divide-line">
              {data.payments.slice(0, 5).map((payment) => (
                <div
                  key={payment._id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <span>
                    <b>{money(payment.amount)}</b>
                    <span className="block text-xs uppercase text-muted">
                      {payment.mode} · {payment.receiptNumber}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-muted">
                      {new Date(payment.paidAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    <button
                      onClick={() =>
                        void downloadReceipt(
                          payment._id,
                          payment.receiptNumber,
                          true,
                        ).catch((err) =>
                          setError(
                            err instanceof Error ? err.message : 'Receipt failed',
                          ),
                        )
                      }
                      className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-deep"
                    >
                      Receipt
                    </button>
                  </span>
                </div>
              ))}
              {data.payments.length === 0 && (
                <p className="py-3 text-sm text-muted">Abhi koi payment record nahi.</p>
              )}
            </div>
          </article>

          <article className="rounded-3xl border border-line bg-card p-5">
            <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-muted">
              <UtensilsCrossed size={14} /> Aaj ka mess menu · {DAY_NAMES[todayIndex]}
            </p>
            {todayMenu ? (
              <dl className="mt-3 space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs font-extrabold uppercase text-muted">Breakfast</dt>
                  <dd className="font-semibold">{todayMenu.breakfast || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold uppercase text-muted">Lunch</dt>
                  <dd className="font-semibold">{todayMenu.lunch || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold uppercase text-muted">Dinner</dt>
                  <dd className="font-semibold">{todayMenu.dinner || '—'}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-muted">Menu abhi set nahi hai.</p>
            )}
          </article>
        </section>

        <section className="mt-3 grid gap-3 lg:grid-cols-2">
          <article className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Notices
            </p>
            <div className="mt-2 divide-y divide-line">
              {data.notices.map((notice) => (
                <div key={notice._id} className="py-3">
                  <p className="flex items-center gap-2 text-sm font-extrabold">
                    {notice.isPinned && <Pin size={13} className="text-deep" />}
                    {notice.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">{notice.message}</p>
                </div>
              ))}
              {data.notices.length === 0 && (
                <p className="py-3 text-sm text-muted">Koi notice nahi hai.</p>
              )}
            </div>
          </article>

          <article className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Meri complaints
            </p>
            <form onSubmit={submitComplaint} className="mt-3 flex flex-wrap gap-2">
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Problem likho, jaise: tap leaking"
                className="min-w-52 flex-1 rounded-full border border-line bg-cream px-4 py-2.5 text-sm font-medium outline-none focus:border-sage"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="rounded-full border border-line bg-cream px-3 py-2.5 text-sm font-bold outline-none"
              >
                <option value="plumbing">Plumbing</option>
                <option value="electrical">Electrical</option>
                <option value="internet">Internet</option>
                <option value="food">Food</option>
                <option value="cleaning">Cleaning</option>
                <option value="other">Other</option>
              </select>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'low' | 'medium' | 'high')
                }
                className="rounded-full border border-line bg-cream px-3 py-2.5 text-sm font-bold outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <button
                type="submit"
                disabled={complaintMutation.isPending}
                className="rounded-full bg-deep px-5 py-2.5 font-display text-sm font-extrabold text-cream disabled:opacity-60"
              >
                {complaintMutation.isPending ? 'Sending…' : 'Complaint bhejo'}
              </button>
            </form>
            <div className="mt-2 divide-y divide-line">
              {data.complaints.map((complaint) => (
                <div
                  key={complaint._id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="text-sm font-semibold">{complaint.title}</span>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold capitalize text-deep">
                    {complaint.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
              {data.complaints.length === 0 && (
                <p className="py-3 text-sm text-muted">Koi complaint nahi hai.</p>
              )}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
