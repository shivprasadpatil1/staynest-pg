import { useState, type FormEvent } from 'react';
import { BedDouble, IndianRupee, MessageSquareWarning } from 'lucide-react';
import { login, register } from '../lib/api';
import { useAuthStore } from '../store/auth';

const DEMO_ACCOUNTS = [
  { label: 'Owner demo', email: 'owner@staynest.demo' },
  { label: 'Manager demo', email: 'manager@staynest.demo' },
  { label: 'Tenant demo', email: 'tenant@staynest.demo' },
];

export default function Login() {
  const setAuth = useAuthStore((state) => state.setAuth);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await login(email, password)
          : await register(name, email, password);
      setAuth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-2">
      <section>
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-deep font-display text-lg font-extrabold text-cream">
            S
          </span>
          <span className="font-display text-2xl font-extrabold tracking-tight">StayNest</span>
        </div>
        <h1 className="mt-10 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Your PG, running on autopilot.
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
          Rent bills generate themselves, reminders go out on time, and every bed,
          payment and complaint stays in one calm place.
        </p>
        <ul className="mt-8 space-y-4 text-sm font-semibold">
          <li className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-deep">
              <IndianRupee size={17} />
            </span>
            Automatic rent billing with late fee &amp; partial payments
          </li>
          <li className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-deep">
              <BedDouble size={17} />
            </span>
            Bed-level occupancy across all your properties
          </li>
          <li className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-deep">
              <MessageSquareWarning size={17} />
            </span>
            Complaints tracked until resolved
          </li>
        </ul>
      </section>

      <section className="rounded-3xl border border-line bg-card p-7 shadow-[0_18px_50px_rgba(47,74,60,0.08)]">
        <h2 className="font-display text-2xl font-extrabold tracking-tight">
          {mode === 'login' ? 'Welcome back' : 'Create owner account'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {mode === 'login'
            ? 'Login to manage your PG properties.'
            : 'Register as a PG owner to get started.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <label className="block text-sm font-bold">
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Shivprasad Patil"
                className="mt-1.5 w-full rounded-xl border border-line bg-cream px-4 py-3 font-medium outline-none focus:border-sage"
              />
            </label>
          )}
          <label className="block text-sm font-bold">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-line bg-cream px-4 py-3 font-medium outline-none focus:border-sage"
            />
          </label>
          <label className="block text-sm font-bold">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Minimum 8 characters, 1 number"
              className="mt-1.5 w-full rounded-xl border border-line bg-cream px-4 py-3 font-medium outline-none focus:border-sage"
            />
          </label>

          {error && (
            <p className="rounded-xl bg-rose-soft px-4 py-3 text-sm font-semibold text-rose-ink">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-deep py-3.5 font-display text-sm font-extrabold text-cream transition hover:opacity-90 disabled:opacity-60"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}
          </button>
        </form>

        <div className="mt-6 border-t border-line pt-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            Try a demo account
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setMode('login');
                  setEmail(account.email);
                  setPassword('demo1234');
                }}
                className="rounded-full bg-mint px-4 py-2 text-xs font-extrabold text-deep"
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === 'login' ? 'New PG owner?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            className="font-extrabold text-deep"
          >
            {mode === 'login' ? 'Create account' : 'Login'}
          </button>
        </p>
      </section>
    </div>
  );
}
