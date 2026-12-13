import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pin, Plus, Trash2 } from 'lucide-react';
import {
  addComplaintComment,
  assignComplaintToMe,
  createComplaint,
  createNotice,
  deleteNotice,
  getMessMenu,
  listComplaints,
  listNotices,
  listProperties,
  listTenants,
  updateComplaintStatus,
  updateMessMenu,
  type ComplaintCategory,
  type ComplaintPriority,
  type MessMenuDay,
} from '../lib/api';

const CATEGORIES: { value: ComplaintCategory; label: string }[] = [
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'internet', label: 'Internet' },
  { value: 'food', label: 'Food' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'other', label: 'Other' },
];

const PRIORITY_STYLES: Record<ComplaintPriority, string> = {
  high: 'bg-rose-soft text-rose-ink',
  medium: 'bg-amber-soft text-amber-ink',
  low: 'bg-mint text-deep',
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sage';

type Tab = 'complaints' | 'notices' | 'menu';

export default function Complaints() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('complaints');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [menuDraft, setMenuDraft] = useState<MessMenuDay[]>([]);
  const [menuSaved, setMenuSaved] = useState(false);

  const [form, setForm] = useState({
    tenantId: '',
    title: '',
    description: '',
    category: 'plumbing' as ComplaintCategory,
    priority: 'medium' as ComplaintPriority,
  });
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    message: '',
    isPinned: false,
    allProperties: false,
  });

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const complaintsQuery = useQuery({
    queryKey: ['complaints', activePropertyId],
    queryFn: () => listComplaints(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const noticesQuery = useQuery({
    queryKey: ['notices', activePropertyId],
    queryFn: () => listNotices(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const menuQuery = useQuery({
    queryKey: ['mess-menu', activePropertyId],
    queryFn: () => getMessMenu(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const tenantsQuery = useQuery({
    queryKey: ['tenants', activePropertyId],
    queryFn: () => listTenants(activePropertyId),
    enabled: Boolean(activePropertyId),
  });

  useEffect(() => {
    if (menuQuery.data) setMenuDraft(menuQuery.data);
  }, [menuQuery.data]);

  const complaints = complaintsQuery.data?.complaints ?? [];
  const summary = complaintsQuery.data?.summary;
  const notices = noticesQuery.data ?? [];
  const tenants = (tenantsQuery.data ?? []).filter((t) => t.status !== 'left');

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['complaints', activePropertyId] });
    void queryClient.invalidateQueries({ queryKey: ['notices', activePropertyId] });
    void queryClient.invalidateQueries({ queryKey: ['mess-menu', activePropertyId] });
  }

  function onError(err: unknown) {
    setError(err instanceof Error ? err.message : 'Something went wrong');
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createComplaint({
        propertyId: activePropertyId,
        tenantId: form.tenantId || undefined,
        title: form.title,
        description: form.description || undefined,
        category: form.category,
        priority: form.priority,
      }),
    onSuccess: () => {
      setShowForm(false);
      setForm((prev) => ({ ...prev, title: '', description: '', tenantId: '' }));
      setError('');
      refresh();
    },
    onError,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'open' | 'in_progress' | 'resolved' }) =>
      updateComplaintStatus(id, status),
    onSuccess: refresh,
    onError,
  });

  const assignMutation = useMutation({
    mutationFn: (id: string) => assignComplaintToMe(id),
    onSuccess: refresh,
    onError,
  });

  const commentMutation = useMutation({
    mutationFn: (id: string) => addComplaintComment(id, commentDraft[id] ?? ''),
    onSuccess: (_data, id) => {
      setCommentDraft((prev) => ({ ...prev, [id]: '' }));
      refresh();
    },
    onError,
  });

  const noticeMutation = useMutation({
    mutationFn: () =>
      createNotice({
        propertyId: noticeForm.allProperties ? undefined : activePropertyId,
        title: noticeForm.title,
        message: noticeForm.message,
        isPinned: noticeForm.isPinned,
      }),
    onSuccess: () => {
      setNoticeForm({ title: '', message: '', isPinned: false, allProperties: false });
      setError('');
      refresh();
    },
    onError,
  });

  const deleteNoticeMutation = useMutation({
    mutationFn: (id: string) => deleteNotice(id),
    onSuccess: refresh,
    onError,
  });

  const menuMutation = useMutation({
    mutationFn: () => updateMessMenu(activePropertyId, menuDraft),
    onSuccess: () => {
      setMenuSaved(true);
      setError('');
      refresh();
    },
    onError,
  });

  function submitComplaint(event: FormEvent) {
    event.preventDefault();
    createMutation.mutate();
  }

  function submitNotice(event: FormEvent) {
    event.preventDefault();
    noticeMutation.mutate();
  }

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading complaints…
      </p>
    );
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">
            Complaints &amp; Notices
          </h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · ${summary?.open ?? 0} open · ${summary?.inProgress ?? 0} in progress${
                  summary?.avgResolutionHours != null
                    ? ` · Avg resolution ${summary.avgResolutionHours} hours`
                    : ''
                }`
              : 'Pehle Rooms page se property add karo'}
          </p>
        </div>
        {activeProperty && tab === 'complaints' && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-full bg-deep px-4 py-2.5 font-display text-sm font-extrabold text-cream"
          >
            <Plus size={16} /> New complaint
          </button>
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
        <div className="mt-6 flex gap-2">
          {(
            [
              ['complaints', 'Complaints'],
              ['notices', 'Notices'],
              ['menu', 'Mess menu'],
            ] as [Tab, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className={`rounded-full px-4 py-2 text-sm font-extrabold ${
                tab === value
                  ? 'bg-deep text-cream'
                  : 'border border-line bg-card text-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {activeProperty && tab === 'complaints' && (
        <>
          {showForm && (
            <form
              onSubmit={submitComplaint}
              className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5 sm:grid-cols-2"
            >
              <label className="text-sm font-bold sm:col-span-2">
                Complaint title
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Water leakage in bathroom"
                  className={inputClass}
                />
              </label>
              <label className="text-sm font-bold">
                Tenant (optional)
                <select
                  value={form.tenantId}
                  onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Common area / no tenant</option>
                  {tenants.map((tenant) => (
                    <option key={tenant._id} value={tenant._id}>
                      {tenant.name}
                      {tenant.currentAllocation
                        ? ` · Room ${tenant.currentAllocation.roomNumber}`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-bold">
                  Category
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ComplaintCategory })
                    }
                    className={inputClass}
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-bold">
                  Priority
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as ComplaintPriority })
                    }
                    className={inputClass}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
              <label className="text-sm font-bold sm:col-span-2">
                Description
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  className={inputClass}
                />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Saving…' : 'Save complaint'}
                </button>
              </div>
            </form>
          )}

          {complaints.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-line bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-extrabold">Koi complaint nahi hai</p>
              <p className="mt-1 text-sm text-muted">
                Sab shaant hai. Nayi complaint aaye to yahan record karo.
              </p>
            </div>
          ) : (
            <section className="mt-5 space-y-3">
              {complaints.map((complaint) => (
                <article
                  key={complaint._id}
                  className="rounded-3xl border border-line bg-card p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display font-extrabold">{complaint.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {CATEGORIES.find((c) => c.value === complaint.category)?.label}
                        {complaint.tenantName && ` · ${complaint.tenantName}`}
                        {complaint.roomNumber && ` · Room ${complaint.roomNumber}`}
                        {complaint.assignedToName &&
                          ` · Assigned to ${complaint.assignedToName}`}
                        {complaint.status === 'resolved' &&
                          complaint.resolutionHours != null &&
                          ` · Solved in ${complaint.resolutionHours} hours`}
                      </p>
                      {complaint.description && (
                        <p className="mt-2 text-sm text-muted">{complaint.description}</p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold capitalize ${PRIORITY_STYLES[complaint.priority]}`}
                    >
                      {complaint.priority}
                    </span>
                  </div>

                  {complaint.comments.length > 0 && (
                    <div className="mt-3 space-y-1.5 rounded-2xl bg-cream p-3">
                      {complaint.comments.map((comment, index) => (
                        <p key={index} className="text-xs">
                          <b>{comment.authorName}:</b>{' '}
                          <span className="text-muted">{comment.text}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EFECE3] px-3 py-1.5 text-xs font-extrabold capitalize text-muted">
                      {complaint.status.replace('_', ' ')}
                    </span>
                    {complaint.status === 'open' && (
                      <>
                        <button
                          onClick={() => assignMutation.mutate(complaint._id)}
                          className="rounded-full border border-line px-3.5 py-1.5 text-xs font-extrabold text-muted"
                        >
                          Assign to me
                        </button>
                        <button
                          onClick={() =>
                            statusMutation.mutate({ id: complaint._id, status: 'in_progress' })
                          }
                          className="rounded-full border border-line px-3.5 py-1.5 text-xs font-extrabold text-muted"
                        >
                          Start work
                        </button>
                      </>
                    )}
                    {complaint.status !== 'resolved' && (
                      <button
                        onClick={() =>
                          statusMutation.mutate({ id: complaint._id, status: 'resolved' })
                        }
                        className="rounded-full bg-deep px-3.5 py-1.5 text-xs font-extrabold text-cream"
                      >
                        Resolve
                      </button>
                    )}
                    {complaint.status === 'resolved' && (
                      <button
                        onClick={() =>
                          statusMutation.mutate({ id: complaint._id, status: 'open' })
                        }
                        className="rounded-full border border-line px-3.5 py-1.5 text-xs font-extrabold text-muted"
                      >
                        Reopen
                      </button>
                    )}
                    <span className="flex min-w-52 flex-1 items-center gap-2">
                      <input
                        value={commentDraft[complaint._id] ?? ''}
                        onChange={(e) =>
                          setCommentDraft((prev) => ({
                            ...prev,
                            [complaint._id]: e.target.value,
                          }))
                        }
                        placeholder="Update likho…"
                        className="w-full rounded-full border border-line bg-cream px-3.5 py-1.5 text-xs font-medium outline-none"
                      />
                      <button
                        disabled={!commentDraft[complaint._id]?.trim()}
                        onClick={() => commentMutation.mutate(complaint._id)}
                        className="rounded-full bg-mint px-3.5 py-1.5 text-xs font-extrabold text-deep disabled:opacity-50"
                      >
                        Add
                      </button>
                    </span>
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}

      {activeProperty && tab === 'notices' && (
        <>
          <form
            onSubmit={submitNotice}
            className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5"
          >
            <label className="text-sm font-bold">
              Notice title
              <input
                required
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                placeholder="Water tank cleaning tomorrow"
                className={inputClass}
              />
            </label>
            <label className="text-sm font-bold">
              Message
              <textarea
                required
                value={noticeForm.message}
                onChange={(e) =>
                  setNoticeForm({ ...noticeForm, message: e.target.value })
                }
                rows={2}
                placeholder="Kal subah 10 se 12 baje tak paani band rahega."
                className={inputClass}
              />
            </label>
            <div className="flex flex-wrap items-center gap-5 text-sm font-semibold">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={noticeForm.isPinned}
                  onChange={(e) =>
                    setNoticeForm({ ...noticeForm, isPinned: e.target.checked })
                  }
                />
                Pin karo (sabse upar dikhega)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={noticeForm.allProperties}
                  onChange={(e) =>
                    setNoticeForm({ ...noticeForm, allProperties: e.target.checked })
                  }
                />
                Saari properties ko bhejo
              </label>
              <button
                type="submit"
                disabled={noticeMutation.isPending}
                className="rounded-full bg-deep px-5 py-2.5 font-display text-sm font-extrabold text-cream disabled:opacity-60"
              >
                {noticeMutation.isPending ? 'Sending…' : 'Notice bhejo'}
              </button>
            </div>
          </form>

          <section className="mt-5 space-y-3">
            {notices.length === 0 && (
              <p className="rounded-3xl border border-dashed border-line bg-card px-6 py-10 text-center text-sm text-muted">
                Abhi koi notice nahi hai.
              </p>
            )}
            {notices.map((notice) => (
              <article
                key={notice._id}
                className="rounded-3xl border border-line bg-card p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 font-display font-extrabold">
                      {notice.isPinned && <Pin size={15} className="text-deep" />}
                      {notice.title}
                    </p>
                    <p className="mt-1 text-sm text-muted">{notice.message}</p>
                    <p className="mt-2 text-xs text-muted">
                      {notice.propertyId ? activeProperty.name : 'All properties'} ·{' '}
                      {new Date(notice.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </p>
                  </div>
                  <button
                    title="Delete notice"
                    onClick={() => deleteNoticeMutation.mutate(notice._id)}
                    className="rounded-full p-2 text-muted hover:bg-rose-soft hover:text-rose-ink"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </section>
        </>
      )}

      {activeProperty && tab === 'menu' && (
        <section className="mt-5 rounded-3xl border border-line bg-card p-5">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {DAY_ORDER.map((dayOfWeek) => {
              const day = menuDraft.find((item) => item.dayOfWeek === dayOfWeek) ?? {
                dayOfWeek,
                breakfast: '',
                lunch: '',
                dinner: '',
              };
              const isToday = new Date().getDay() === dayOfWeek;
              return (
                <article
                  key={dayOfWeek}
                  className={`rounded-2xl border p-4 ${
                    isToday ? 'border-sage bg-mint/50' : 'border-line bg-cream'
                  }`}
                >
                  <p className="font-display font-extrabold">
                    {DAYS[dayOfWeek]}
                    {isToday && (
                      <span className="ml-2 rounded-full bg-deep px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-cream">
                        Today
                      </span>
                    )}
                  </p>
                  {(['breakfast', 'lunch', 'dinner'] as const).map((meal) => (
                    <label key={meal} className="mt-3 block text-xs font-bold capitalize">
                      {meal}
                      <input
                        value={day[meal]}
                        onChange={(e) => {
                          setMenuSaved(false);
                          setMenuDraft((prev) => {
                            const rest = prev.filter(
                              (item) => item.dayOfWeek !== dayOfWeek,
                            );
                            return [
                              ...rest,
                              { ...day, [meal]: e.target.value },
                            ].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
                          });
                        }}
                        placeholder={
                          meal === 'breakfast'
                            ? 'Poha, chai'
                            : meal === 'lunch'
                              ? 'Dal, sabzi, roti, rice'
                              : 'Paneer, roti, jeera rice'
                        }
                        className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 text-sm font-medium outline-none focus:border-sage"
                      />
                    </label>
                  ))}
                </article>
              );
            })}
          </div>
          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={() => menuMutation.mutate()}
              disabled={menuMutation.isPending}
              className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              {menuMutation.isPending ? 'Saving…' : 'Mess menu save karo'}
            </button>
            {menuSaved && (
              <span className="text-sm font-semibold text-deep">Menu save ho gaya.</span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
