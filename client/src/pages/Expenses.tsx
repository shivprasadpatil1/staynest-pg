import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import {
  createExpense,
  deleteExpense,
  listBills,
  listExpenses,
  listProperties,
  type ExpenseCategory,
} from '../lib/api';

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'food', label: 'Food & mess' },
  { value: 'staff', label: 'Staff salary' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'internet', label: 'Internet' },
  { value: 'water', label: 'Water' },
  { value: 'other', label: 'Other' },
];

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sage';

function money(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export default function Expenses() {
  const queryClient = useQueryClient();
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    category: 'food' as ExpenseCategory,
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
  });

  const propertiesQuery = useQuery({ queryKey: ['properties'], queryFn: listProperties });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const expensesQuery = useQuery({
    queryKey: ['expenses', activePropertyId, month],
    queryFn: () => listExpenses(activePropertyId, month),
    enabled: Boolean(activePropertyId),
  });
  const billsQuery = useQuery({
    queryKey: ['bills', activePropertyId, month],
    queryFn: () => listBills(activePropertyId, month),
    enabled: Boolean(activePropertyId),
  });

  const expenses = expensesQuery.data?.expenses ?? [];
  const totalExpense = expensesQuery.data?.summary.total ?? 0;
  const byCategory = expensesQuery.data?.summary.byCategory ?? {};
  const collected = billsQuery.data?.summary.totalCollected ?? 0;
  const pending = billsQuery.data?.summary.totalPending ?? 0;
  const profit = collected - totalExpense;
  const maxCategory = Math.max(...Object.values(byCategory), 1);

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['expenses', activePropertyId, month] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard', activePropertyId, month] });
  }

  function onError(err: unknown) {
    setError(err instanceof Error ? err.message : 'Something went wrong');
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createExpense({
        propertyId: activePropertyId,
        category: form.category,
        amount: Number(form.amount),
        date: form.date,
        note: form.note || undefined,
      }),
    onSuccess: () => {
      setShowForm(false);
      setForm((prev) => ({ ...prev, amount: '', note: '' }));
      setError('');
      refresh();
    },
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (expenseId: string) => deleteExpense(expenseId),
    onSuccess: refresh,
    onError,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    createMutation.mutate();
  }

  if (propertiesQuery.isLoading) {
    return (
      <p className="py-16 text-center text-sm font-semibold text-muted">
        Loading expenses…
      </p>
    );
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Expenses</h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · Collection ${money(collected)} · Kharcha ${money(totalExpense)}`
              : 'Pehle Rooms page se property add karo'}
          </p>
        </div>
        {activeProperty && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-full border border-line bg-card px-4 py-2.5 text-sm font-bold outline-none"
            />
            <button
              onClick={() => setShowForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-full bg-deep px-4 py-2.5 font-display text-sm font-extrabold text-cream"
            >
              <Plus size={16} /> Add expense
            </button>
          </div>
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
          className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label className="text-sm font-bold">
            Category
            <select
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value as ExpenseCategory })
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
            Amount (₹)
            <input
              type="number"
              min={1}
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="15000"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Date
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Note
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="December electricity bill"
              className={inputClass}
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={createMutation.isPending || !form.amount}
              className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              {createMutation.isPending ? 'Saving…' : 'Save expense'}
            </button>
          </div>
        </form>
      )}

      {activeProperty && (
        <section className="mt-6 grid gap-3 lg:grid-cols-2">
          <article className="rounded-3xl border border-line bg-card p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Category-wise kharcha
            </p>
            <p className="mt-1.5 font-display text-3xl font-extrabold tracking-tight">
              {money(totalExpense)}
            </p>
            <div className="mt-4 space-y-3">
              {CATEGORIES.filter((c) => byCategory[c.value]).map((category) => (
                <div key={category.value}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{category.label}</span>
                    <b>{money(byCategory[category.value])}</b>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EAE6DA]">
                    <div
                      className="h-full rounded-full bg-sage"
                      style={{
                        width: `${Math.round((byCategory[category.value] / maxCategory) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
              {expenses.length === 0 && (
                <p className="text-sm text-muted">
                  Is month ka koi kharcha add nahi hua hai.
                </p>
              )}
            </div>
          </article>

          <article className="rounded-3xl bg-mint p-5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-deep">
              Is month ka profit
            </p>
            <p className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-deep">
              {money(profit)}
            </p>
            <div className="mt-4 space-y-1.5 text-sm text-deep">
              <p>
                Collection <b>{money(collected)}</b>
              </p>
              <p>
                − Expenses <b>{money(totalExpense)}</b>
              </p>
              <p>
                = Profit <b>{money(profit)}</b>
              </p>
            </div>
            {pending > 0 && (
              <p className="mt-4 text-xs font-semibold text-deep">
                Pending {money(pending)} collect hone par profit {money(profit + pending)}{' '}
                ho jayega.
              </p>
            )}
          </article>
        </section>
      )}

      {activeProperty && expenses.length > 0 && (
        <section className="mt-3 rounded-3xl border border-line bg-card px-5 py-2">
          <div className="divide-y divide-line">
            {expenses.map((expense) => (
              <div
                key={expense._id}
                className="flex items-center justify-between gap-3 py-3.5"
              >
                <div>
                  <p className="text-sm font-extrabold">
                    {CATEGORIES.find((c) => c.value === expense.category)?.label}
                    {expense.note && (
                      <span className="ml-2 font-medium text-muted">{expense.note}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {new Date(expense.date).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <b className="font-display">{money(expense.amount)}</b>
                  <button
                    title="Delete expense"
                    onClick={() => deleteMutation.mutate(expense._id)}
                    className="rounded-full p-2 text-muted hover:bg-rose-soft hover:text-rose-ink"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
