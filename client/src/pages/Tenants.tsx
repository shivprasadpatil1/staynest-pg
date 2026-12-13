import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, LogOut, Plus, Search } from 'lucide-react';
import {
  completeSettlement,
  createTenant,
  createTenantLogin,
  getSettlement,
  listProperties,
  listRooms,
  listTenants,
  moveOutTenant,
  transferTenant,
  updateTenantStatus,
  type Tenant,
  type TenantStatus,
} from '../lib/api';

const STATUS_STYLES: Record<TenantStatus, string> = {
  active: 'bg-mint text-deep',
  notice: 'bg-[#E8E4F3] text-[#5B4E8C]',
  left: 'bg-[#EFECE3] text-muted',
};

const STATUS_LABELS: Record<TenantStatus, string> = {
  active: 'Active',
  notice: 'Notice period',
  left: 'Left',
};

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sage';

function initials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export default function Tenants() {
  const queryClient = useQueryClient();
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [statusFilter, setStatusFilter] = useState<TenantStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [transferTenantId, setTransferTenantId] = useState('');
  const [transferBedId, setTransferBedId] = useState('');
  const [confirmMoveOutId, setConfirmMoveOutId] = useState('');
  const [settlementTenantId, setSettlementTenantId] = useState('');
  const [damageCharges, setDamageCharges] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [settlementMessage, setSettlementMessage] = useState('');
  const [loginTenantId, setLoginTenantId] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginMessage, setLoginMessage] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    emergencyPhone: '',
    depositAmount: 10000,
    joiningDate: new Date().toISOString().slice(0, 10),
    bedId: '',
  });

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const tenantsQuery = useQuery({
    queryKey: ['tenants', activePropertyId],
    queryFn: () => listTenants(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const tenants = tenantsQuery.data ?? [];

  const roomsQuery = useQuery({
    queryKey: ['rooms', activePropertyId],
    queryFn: () => listRooms(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const vacantBeds = useMemo(
    () =>
      (roomsQuery.data ?? []).flatMap((room) =>
        room.beds
          .filter((bed) => bed.status === 'vacant')
          .map((bed) => ({
            bedId: bed._id,
            label: `Room ${room.roomNumber} · Bed ${bed.label} · ₹${room.rentPerBed.toLocaleString('en-IN')}/month`,
          })),
      ),
    [roomsQuery.data],
  );

  const visibleTenants = useMemo(
    () =>
      tenants.filter((tenant) => {
        const matchesStatus = statusFilter === 'all' || tenant.status === statusFilter;
        const term = search.trim().toLowerCase();
        const matchesSearch =
          !term ||
          tenant.name.toLowerCase().includes(term) ||
          tenant.phone.includes(term);
        return matchesStatus && matchesSearch;
      }),
    [tenants, statusFilter, search],
  );

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tenants', activePropertyId] });
    void queryClient.invalidateQueries({ queryKey: ['rooms', activePropertyId] });
    void queryClient.invalidateQueries({ queryKey: ['properties'] });
  }

  function onError(err: unknown) {
    setError(err instanceof Error ? err.message : 'Something went wrong');
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createTenant({
        name: form.name,
        phone: form.phone,
        emergencyPhone: form.emergencyPhone || undefined,
        depositAmount: form.depositAmount,
        joiningDate: form.joiningDate,
        bedId: form.bedId,
      }),
    onSuccess: () => {
      setShowForm(false);
      setForm((prev) => ({ ...prev, name: '', phone: '', emergencyPhone: '', bedId: '' }));
      setError('');
      refresh();
    },
    onError,
  });

  const statusMutation = useMutation({
    mutationFn: (tenant: Tenant) =>
      updateTenantStatus(tenant._id, tenant.status === 'notice' ? 'active' : 'notice'),
    onSuccess: refresh,
    onError,
  });

  const transferMutation = useMutation({
    mutationFn: () => transferTenant(transferTenantId, transferBedId),
    onSuccess: () => {
      setTransferTenantId('');
      setTransferBedId('');
      setError('');
      refresh();
    },
    onError,
  });

  const settlementQuery = useQuery({
    queryKey: ['settlement', settlementTenantId],
    queryFn: () => getSettlement(settlementTenantId),
    enabled: Boolean(settlementTenantId),
  });

  const settlementMutation = useMutation({
    mutationFn: () =>
      completeSettlement(
        settlementTenantId,
        Number(damageCharges) || 0,
        Number(otherCharges) || 0,
      ),
    onSuccess: (data) => {
      setSettlementMessage(data.message);
      setError('');
      refresh();
      void queryClient.invalidateQueries({
        queryKey: ['settlement', settlementTenantId],
      });
    },
    onError,
  });

  const loginMutation = useMutation({
    mutationFn: () => createTenantLogin(loginTenantId, loginEmail, loginPassword),
    onSuccess: (message) => {
      setLoginMessage(`${message}: ${loginEmail}`);
      setLoginPassword('');
      setError('');
      refresh();
    },
    onError,
  });

  const moveOutMutation = useMutation({
    mutationFn: (tenantId: string) => moveOutTenant(tenantId),
    onSuccess: () => {
      setConfirmMoveOutId('');
      setError('');
      refresh();
    },
    onError,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    createMutation.mutate();
  }

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading tenants…
      </p>
    );
  }

  const activeCount = tenants.filter((t) => t.status === 'active').length;
  const noticeCount = tenants.filter((t) => t.status === 'notice').length;

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Tenants</h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · ${activeCount} active · ${noticeCount} on notice · ${vacantBeds.length} beds vacant`
              : 'Pehle Rooms page se property add karo'}
          </p>
        </div>
        {activeProperty && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-full bg-deep px-4 py-2.5 font-display text-sm font-extrabold text-cream"
          >
            <Plus size={16} /> Add tenant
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

      {showForm && activeProperty && (
        <form
          onSubmit={submit}
          className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <label className="text-sm font-bold">
            Tenant name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Aarav Patil"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Phone
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="9876543210"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Emergency phone
            <input
              value={form.emergencyPhone}
              onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Joining date
            <input
              type="date"
              required
              value={form.joiningDate}
              onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Security deposit (₹)
            <input
              type="number"
              min={0}
              required
              value={form.depositAmount}
              onChange={(e) =>
                setForm({ ...form, depositAmount: Number(e.target.value) })
              }
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Bed assign karo
            <select
              required
              value={form.bedId}
              onChange={(e) => setForm({ ...form, bedId: e.target.value })}
              className={inputClass}
            >
              <option value="">Vacant bed chuno…</option>
              {vacantBeds.map((bed) => (
                <option key={bed.bedId} value={bed.bedId}>
                  {bed.label}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2 lg:col-span-3">
            {vacantBeds.length === 0 ? (
              <p className="text-sm font-semibold text-amber-ink">
                Koi bed khaali nahi hai — pehle Rooms page se naya room add karo.
              </p>
            ) : (
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
              >
                {createMutation.isPending
                  ? 'Saving…'
                  : 'Save tenant — bed occupied ho jayega'}
              </button>
            )}
          </div>
        </form>
      )}

      {activeProperty && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <label className="flex min-w-52 flex-1 items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm text-muted sm:max-w-xs">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Naam ya phone search karo"
                className="w-full bg-transparent font-medium text-ink outline-none"
              />
            </label>
            {(
              [
                ['all', 'All'],
                ['active', 'Active'],
                ['notice', 'Notice period'],
                ['left', 'Left'],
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

          {tenantsQuery.isLoading ? (
            <p className="py-14 text-center text-sm font-semibold text-muted">
              Tenants load ho rahe hain…
            </p>
          ) : visibleTenants.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-line bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-extrabold">Koi tenant nahi mila</p>
              <p className="mt-1 text-sm text-muted">
                “Add tenant” se pehla tenant add karke bed assign karo.
              </p>
            </div>
          ) : (
            <section className="mt-5 rounded-3xl border border-line bg-card px-5 py-2">
              <div className="divide-y divide-line">
                {visibleTenants.map((tenant) => (
                  <article key={tenant._id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-mint text-sm font-extrabold text-deep">
                          {initials(tenant.name)}
                        </span>
                        <div>
                          <p className="font-display font-extrabold">{tenant.name}</p>
                          <p className="text-xs text-muted">
                            {tenant.phone}
                            {tenant.currentAllocation
                              ? ` · Room ${tenant.currentAllocation.roomNumber} · Bed ${tenant.currentAllocation.bedLabel} · ₹${tenant.currentAllocation.monthlyRent.toLocaleString('en-IN')}/month`
                              : ' · No bed allocated'}
                            {` · Deposit ₹${tenant.depositAmount.toLocaleString('en-IN')}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_STYLES[tenant.status]}`}
                        >
                          {STATUS_LABELS[tenant.status]}
                        </span>
                        {tenant.status === 'left' && (
                          <button
                            onClick={() => {
                              setSettlementTenantId(
                                settlementTenantId === tenant._id ? '' : tenant._id,
                              );
                              setSettlementMessage('');
                            }}
                            className="rounded-full bg-mint px-3 py-1.5 text-xs font-extrabold text-deep"
                          >
                            Settlement
                          </button>
                        )}
                        {tenant.status !== 'left' && (
                          <>
                            <button
                              onClick={() => statusMutation.mutate(tenant)}
                              className="rounded-full border border-line px-3 py-1.5 text-xs font-extrabold text-muted"
                            >
                              {tenant.status === 'notice' ? 'Notice cancel' : 'Notice mark'}
                            </button>
                            <button
                              onClick={() => {
                                setTransferTenantId(
                                  transferTenantId === tenant._id ? '' : tenant._id,
                                );
                                setTransferBedId('');
                              }}
                              className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-extrabold text-muted"
                            >
                              <ArrowRightLeft size={13} /> Transfer
                            </button>
                            <button
                              onClick={() =>
                                setConfirmMoveOutId(
                                  confirmMoveOutId === tenant._id ? '' : tenant._id,
                                )
                              }
                              className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-extrabold text-muted"
                            >
                              <LogOut size={13} /> Move out
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {transferTenantId === tenant._id && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-cream p-3">
                        <select
                          value={transferBedId}
                          onChange={(e) => setTransferBedId(e.target.value)}
                          className="min-w-64 flex-1 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm font-medium outline-none"
                        >
                          <option value="">Naya vacant bed chuno…</option>
                          {vacantBeds.map((bed) => (
                            <option key={bed.bedId} value={bed.bedId}>
                              {bed.label}
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={!transferBedId || transferMutation.isPending}
                          onClick={() => transferMutation.mutate()}
                          className="rounded-full bg-deep px-4 py-2.5 text-sm font-extrabold text-cream disabled:opacity-50"
                        >
                          Transfer confirm
                        </button>
                      </div>
                    )}

                    {confirmMoveOutId === tenant._id && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-soft p-3 text-sm">
                        <span className="font-semibold text-amber-ink">
                          {tenant.name} ka move-out confirm karo? Bed vacant ho jayega.
                          Deposit ₹{tenant.depositAmount.toLocaleString('en-IN')} ka
                          settlement billing module me hoga.
                        </span>
                        <button
                          disabled={moveOutMutation.isPending}
                          onClick={() => moveOutMutation.mutate(tenant._id)}
                          className="rounded-full bg-deep px-4 py-2 text-sm font-extrabold text-cream disabled:opacity-50"
                        >
                          Haan, move out
                        </button>
                      </div>
                    )}

                    {settlementTenantId === tenant._id && (
                      <div className="mt-3 rounded-2xl bg-cream p-4">
                        {settlementQuery.isLoading ? (
                          <p className="text-sm text-muted">Hisaab load ho raha hai…</p>
                        ) : settlementQuery.data?.settlement ? (
                          <p className="text-sm font-semibold text-deep">
                            Settlement complete hai. Deposit ₹
                            {settlementQuery.data.settlement.depositAmount.toLocaleString(
                              'en-IN',
                            )}
                            , deductions ₹
                            {settlementQuery.data.settlement.totalDeductions.toLocaleString(
                              'en-IN',
                            )}
                            {settlementQuery.data.settlement.refundAmount > 0 &&
                              `, refund ₹${settlementQuery.data.settlement.refundAmount.toLocaleString('en-IN')}`}
                            {settlementQuery.data.settlement.payableAmount > 0 &&
                              `, tenant se ₹${settlementQuery.data.settlement.payableAmount.toLocaleString('en-IN')} aur lena hai`}
                            .
                          </p>
                        ) : settlementQuery.data ? (
                          <>
                            <p className="text-sm">
                              Deposit{' '}
                              <b>
                                ₹
                                {settlementQuery.data.preview.depositAmount.toLocaleString(
                                  'en-IN',
                                )}
                              </b>{' '}
                              · Pending rent{' '}
                              <b>
                                ₹
                                {settlementQuery.data.preview.pendingRent.toLocaleString(
                                  'en-IN',
                                )}
                              </b>
                            </p>
                            <div className="mt-3 flex flex-wrap items-end gap-2">
                              <label className="text-xs font-bold">
                                Damage charges (₹)
                                <input
                                  type="number"
                                  min={0}
                                  value={damageCharges}
                                  onChange={(e) => setDamageCharges(e.target.value)}
                                  className="mt-1 block w-36 rounded-xl border border-line bg-card px-3 py-2 text-sm font-bold outline-none"
                                />
                              </label>
                              <label className="text-xs font-bold">
                                Other charges (₹)
                                <input
                                  type="number"
                                  min={0}
                                  value={otherCharges}
                                  onChange={(e) => setOtherCharges(e.target.value)}
                                  className="mt-1 block w-36 rounded-xl border border-line bg-card px-3 py-2 text-sm font-bold outline-none"
                                />
                              </label>
                              <button
                                disabled={settlementMutation.isPending}
                                onClick={() => settlementMutation.mutate()}
                                className="rounded-full bg-deep px-4 py-2.5 text-sm font-extrabold text-cream disabled:opacity-50"
                              >
                                {settlementMutation.isPending
                                  ? 'Saving…'
                                  : 'Settlement complete karo'}
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-muted">
                              Deposit se pending rent clear ho jayega, bacha paisa refund
                              hoga.
                            </p>
                          </>
                        ) : null}
                        {settlementMessage && (
                          <p className="mt-3 rounded-xl bg-mint px-3.5 py-2.5 text-sm font-semibold text-deep">
                            {settlementMessage}
                          </p>
                        )}
                      </div>
                    )}

                    {loginTenantId === tenant._id && (
                      <div className="mt-3 rounded-2xl bg-cream p-4">
                        <p className="text-sm font-bold">
                          Tenant portal login — tenant sirf apna rent, complaint aur
                          menu dekhega.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <input
                            type="email"
                            required
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="tenant@email.com"
                            className="min-w-52 flex-1 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-medium outline-none"
                          />
                          <input
                            type="text"
                            required
                            minLength={8}
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Password (8+ chars, 1 number)"
                            className="min-w-52 flex-1 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-medium outline-none"
                          />
                          <button
                            disabled={loginMutation.isPending}
                            onClick={() => loginMutation.mutate()}
                            className="rounded-full bg-deep px-5 py-2.5 text-sm font-extrabold text-cream disabled:opacity-50"
                          >
                            {loginMutation.isPending ? 'Creating…' : 'Login create karo'}
                          </button>
                        </div>
                        {loginMessage && (
                          <p className="mt-3 rounded-xl bg-mint px-3.5 py-2.5 text-sm font-semibold text-deep">
                            {loginMessage}
                          </p>
                        )}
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
