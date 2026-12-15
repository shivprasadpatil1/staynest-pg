import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createManager,
  listAuditLogs,
  listNotifications,
  listProperties,
  runReminders,
  updateProperty,
} from '../lib/api';
import { useAuthStore } from '../store/auth';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sage';

export default function Settings() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [saved, setSaved] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPassword, setManagerPassword] = useState('');
  const [managerMessage, setManagerMessage] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    area: '',
    city: '',
    amenities: '',
    rentDueDay: 5,
    graceDays: 3,
    lateFeePerDay: 50,
    noticePeriodDays: 30,
    reminderBeforeDue: true,
    reminderOnDue: true,
    reminderOverdue: true,
  });

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  useEffect(() => {
    if (!activeProperty) return;
    setForm({
      name: activeProperty.name,
      area: activeProperty.area,
      city: activeProperty.city,
      amenities: activeProperty.amenities.join(', '),
      rentDueDay: activeProperty.rentDueDay,
      graceDays: activeProperty.graceDays,
      lateFeePerDay: activeProperty.lateFeePerDay,
      noticePeriodDays: activeProperty.noticePeriodDays,
      reminderBeforeDue: activeProperty.reminderSettings?.beforeDue ?? true,
      reminderOnDue: activeProperty.reminderSettings?.onDue ?? true,
      reminderOverdue: activeProperty.reminderSettings?.overdue ?? true,
    });
    setSaved(false);
  }, [activeProperty]);

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
  });
  const auditQuery = useQuery({
    queryKey: ['audit-logs', activePropertyId],
    queryFn: () => listAuditLogs(activePropertyId),
    enabled: Boolean(activePropertyId),
  });

  const reminderMutation = useMutation({
    mutationFn: runReminders,
    onSuccess: (data) => {
      setReminderMessage(data.message);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  const managerMutation = useMutation({
    mutationFn: () => createManager(managerName, managerEmail, managerPassword),
    onSuccess: (message) => {
      setManagerMessage(`${message}: ${managerEmail}`);
      setManagerName('');
      setManagerEmail('');
      setManagerPassword('');
      setError('');
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      updateProperty(activePropertyId, {
        name: form.name,
        area: form.area,
        city: form.city,
        amenities: form.amenities
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        rentDueDay: form.rentDueDay,
        graceDays: form.graceDays,
        lateFeePerDay: form.lateFeePerDay,
        noticePeriodDays: form.noticePeriodDays,
        reminderSettings: {
          beforeDue: form.reminderBeforeDue,
          onDue: form.reminderOnDue,
          overdue: form.reminderOverdue,
        },
      }),
    onSuccess: () => {
      setSaved(true);
      setError('');
      void queryClient.invalidateQueries({ queryKey: ['properties'] });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    saveMutation.mutate();
  }

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading settings…
      </p>
    );
  }

  const reminders: {
    key: 'reminderBeforeDue' | 'reminderOnDue' | 'reminderOverdue';
    label: string;
    detail: string;
  }[] = [
    {
      key: 'reminderBeforeDue',
      label: 'Email 3 days before due date',
      detail: 'Remind the tenant in advance',
    },
    {
      key: 'reminderOnDue',
      label: 'Email on due date',
      detail: 'Reminder on the due date',
    },
    {
      key: 'reminderOverdue',
      label: 'Email when overdue',
      detail: 'After the grace period reminder',
    },
  ];

  return (
    <div>
      <header>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          {activeProperty
            ? `${activeProperty.name} · ${activeProperty.area}, ${activeProperty.city}`
            : 'Add a property from the Rooms page first'}
        </p>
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
        <form onSubmit={submit} className="mt-6 grid gap-3 lg:grid-cols-3">
          <section className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Property details
            </p>
            <label className="mt-4 block text-sm font-bold">
              Property name
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              Area
              <input
                required
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              City
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              Amenities (separate with commas)
              <input
                value={form.amenities}
                onChange={(e) => setForm({ ...form, amenities: e.target.value })}
                className={inputClass}
              />
            </label>
          </section>

          <section className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Rent rules
            </p>
            <label className="mt-4 block text-sm font-bold">
              Rent due date (day of the month)
              <input
                type="number"
                min={1}
                max={28}
                required
                value={form.rentDueDay}
                onChange={(e) =>
                  setForm({ ...form, rentDueDay: Number(e.target.value) })
                }
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              Grace period (days)
              <input
                type="number"
                min={0}
                max={15}
                required
                value={form.graceDays}
                onChange={(e) => setForm({ ...form, graceDays: Number(e.target.value) })}
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              Late fee (₹ / day)
              <input
                type="number"
                min={0}
                required
                value={form.lateFeePerDay}
                onChange={(e) =>
                  setForm({ ...form, lateFeePerDay: Number(e.target.value) })
                }
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-sm font-bold">
              Notice period (days)
              <input
                type="number"
                min={0}
                max={90}
                required
                value={form.noticePeriodDays}
                onChange={(e) =>
                  setForm({ ...form, noticePeriodDays: Number(e.target.value) })
                }
                className={inputClass}
              />
            </label>
            <p className="mt-3 text-xs text-muted">
              New rules apply to future bills; existing bills stay unchanged.
            </p>
          </section>

          <section className="space-y-3">
            <div className="rounded-3xl border border-line bg-card p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Automatic reminders
              </p>
              <div className="mt-2 divide-y divide-line">
                {reminders.map((reminder) => (
                  <label
                    key={reminder.key}
                    className="flex cursor-pointer items-center justify-between gap-3 py-3"
                  >
                    <span>
                      <span className="block text-sm font-bold">{reminder.label}</span>
                      <span className="text-xs text-muted">{reminder.detail}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={form[reminder.key]}
                      onChange={(e) =>
                        setForm({ ...form, [reminder.key]: e.target.checked })
                      }
                      className="h-5 w-5 accent-[#2F4A3C]"
                    />
                  </label>
                ))}
                <div className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block text-sm font-bold">WhatsApp reminder</span>
                    <span className="text-xs text-muted">
                      Free click-to-send from the Rent page — tap WhatsApp next to
                      any unpaid bill
                    </span>
                  </span>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-deep">
                    On
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-line bg-card p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Team &amp; permissions
              </p>
              <div className="mt-2 divide-y divide-line text-sm">
                <div className="flex items-center justify-between py-3">
                  <span>
                    <b>{user?.name} (you)</b>
                    <span className="block text-xs text-muted">
                      {user?.role === 'owner'
                        ? 'Full access'
                        : 'Daily operations, cannot delete payments or change settings'}
                    </span>
                  </span>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold capitalize text-deep">
                    {user?.role}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span>
                    <b>Manager</b>
                    <span className="block text-xs text-muted">
                      Daily operations, cannot delete payments
                    </span>
                  </span>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-deep">
                    Manager
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span>
                    <b>Tenants</b>
                    <span className="block text-xs text-muted">
                      Can only see their own data
                    </span>
                  </span>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-deep">
                    Tenant
                  </span>
                </div>
              </div>
              {user?.role === 'owner' && (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="text-sm font-extrabold">Add a manager</p>
                  <input
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="Manager's name"
                    className="mt-2 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none"
                  />
                  <input
                    type="email"
                    value={managerEmail}
                    onChange={(e) => setManagerEmail(e.target.value)}
                    placeholder="manager@email.com"
                    className="mt-2 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none"
                  />
                  <input
                    value={managerPassword}
                    onChange={(e) => setManagerPassword(e.target.value)}
                    placeholder="Password (8+ chars, 1 number)"
                    className="mt-2 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none"
                  />
                  <button
                    type="button"
                    disabled={managerMutation.isPending}
                    onClick={() => managerMutation.mutate()}
                    className="mt-3 rounded-full bg-deep px-5 py-2.5 text-sm font-extrabold text-cream disabled:opacity-60"
                  >
                    {managerMutation.isPending ? 'Creating…' : 'Create manager'}
                  </button>
                  {managerMessage && (
                    <p className="mt-3 rounded-xl bg-mint px-3.5 py-2.5 text-sm font-semibold text-deep">
                      {managerMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          <div className="flex items-center gap-3 lg:col-span-3">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-full bg-deep px-6 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save settings'}
            </button>
            {saved && (
              <span className="text-sm font-semibold text-deep">
                Settings saved.
              </span>
            )}
          </div>
        </form>
      )}

      {activeProperty && (
        <section className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="rounded-3xl border border-line bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Rent reminders
              </p>
              <button
                onClick={() => reminderMutation.mutate()}
                disabled={reminderMutation.isPending}
                className="rounded-full bg-mint px-4 py-2 text-xs font-extrabold text-deep disabled:opacity-60"
              >
                {reminderMutation.isPending ? 'Running…' : 'Run reminders now'}
              </button>
            </div>
            {reminderMessage && (
              <p className="mt-3 rounded-xl bg-mint px-3.5 py-2.5 text-xs font-semibold text-deep">
                {reminderMessage}
              </p>
            )}
            <div className="mt-2 divide-y divide-line">
              {(notificationsQuery.data ?? []).slice(0, 6).map((notification) => (
                <div key={notification._id} className="py-3">
                  <p className="text-sm font-bold">{notification.subject}</p>
                  <p className="text-xs text-muted">
                    {notification.tenantName ?? 'Tenant'} ·{' '}
                    {notification.recipientEmail ?? 'no email'} ·{' '}
                    <span className="font-extrabold capitalize">
                      {notification.status}
                    </span>
                  </p>
                </div>
              ))}
              {(notificationsQuery.data ?? []).length === 0 && (
                <p className="py-3 text-sm text-muted">
                  No reminders created yet. Reminders run automatically every day, or
                  run them now with the button above.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Activity log — who did what, and when
            </p>
            <div className="mt-2 divide-y divide-line">
              {(auditQuery.data ?? []).slice(0, 8).map((log) => (
                <div key={log._id} className="py-3">
                  <p className="text-sm font-semibold">{log.details}</p>
                  <p className="text-xs text-muted">
                    {log.actorName} ·{' '}
                    {new Date(log.createdAt).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              ))}
              {(auditQuery.data ?? []).length === 0 && (
                <p className="py-3 text-sm text-muted">
                  Payments, transfers, move-outs and setting changes will be recorded here.
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
