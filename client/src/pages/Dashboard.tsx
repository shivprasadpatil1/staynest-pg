import { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BedDouble,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Settings as SettingsIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuthStore } from '../store/auth';
import Rooms from './Rooms';
import Tenants from './Tenants';
import Rent from './Rent';
import Expenses from './Expenses';
import DashboardHome from './DashboardHome';
import Complaints from './Complaints';
import Reports from './Reports';
import Settings from './Settings';
import TenantPortal from './TenantPortal';

export type PageKey =
  | 'dashboard'
  | 'rooms'
  | 'tenants'
  | 'rent'
  | 'expenses'
  | 'complaints'
  | 'reports'
  | 'settings';

const NAV: { label: string; shortLabel: string; icon: typeof LayoutDashboard; key: PageKey }[] = [
  { label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, key: 'dashboard' },
  { label: 'Rooms & Beds', shortLabel: 'Rooms', icon: BedDouble, key: 'rooms' },
  { label: 'Tenants', shortLabel: 'Tenants', icon: Users, key: 'tenants' },
  { label: 'Rent & Payments', shortLabel: 'Rent', icon: IndianRupee, key: 'rent' },
  { label: 'Expenses', shortLabel: 'Expenses', icon: Wallet, key: 'expenses' },
  { label: 'Complaints', shortLabel: 'Complaints', icon: MessageSquareWarning, key: 'complaints' },
  { label: 'Reports', shortLabel: 'Reports', icon: BarChart3, key: 'reports' },
  { label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon, key: 'settings' },
];

const MOBILE_MAIN = NAV.slice(0, 4);
const MOBILE_MORE = NAV.slice(4);

export default function Dashboard({
  page,
  onNavigate,
  onBack,
  canGoBack,
}: {
  page: PageKey;
  onNavigate: (page: PageKey) => void;
  onBack: () => void;
  canGoBack: boolean;
}) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [showMore, setShowMore] = useState(false);

  if (user?.role === 'tenant') return <TenantPortal />;

  const currentPage = NAV.find((item) => item.key === page);
  const moreIsActive = MOBILE_MORE.some((item) => item.key === page);

  function go(next: PageKey) {
    setShowMore(false);
    onNavigate(next);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl gap-6 px-4 pb-24 pt-4 sm:px-6 lg:py-5">
      <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-60 shrink-0 flex-col rounded-3xl border border-line bg-card p-5 lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-deep font-display font-extrabold text-cream">
            S
          </span>
          <span className="font-display text-lg font-extrabold tracking-tight">
            StayNest
          </span>
        </div>

        <nav className="mt-8 space-y-1">
          {NAV.map((item) => (
            <button
              key={item.key}
              onClick={() => go(item.key)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold ${
                item.key === page ? 'bg-mint text-deep' : 'text-muted hover:bg-cream'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="mt-auto border-t border-line pt-4">
          <p className="text-sm font-extrabold">{user?.name}</p>
          <p className="text-xs capitalize text-muted">{user?.role} account</p>
          <button
            onClick={logout}
            className="mt-3 flex items-center gap-2 text-sm font-bold text-muted hover:text-ink"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 -mx-4 mb-4 flex items-center gap-3 border-b border-line bg-cream/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
          {canGoBack ? (
            <button
              onClick={onBack}
              aria-label="Go back"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-deep"
            >
              <ArrowLeft size={19} />
            </button>
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-deep font-display font-extrabold text-cream">
              S
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-extrabold leading-tight">
              {currentPage?.label ?? 'StayNest'}
            </p>
            <p className="truncate text-xs text-muted">
              {user?.name} · <span className="capitalize">{user?.role}</span>
            </p>
          </div>
          <button
            onClick={logout}
            aria-label="Logout"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-card text-muted"
          >
            <LogOut size={18} />
          </button>
        </header>

        {canGoBack && page !== 'dashboard' && (
          <button
            onClick={onBack}
            className="mb-4 hidden items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-bold text-deep lg:inline-flex"
          >
            <ArrowLeft size={16} /> Back
          </button>
        )}

        {page === 'rooms' ? (
          <Rooms />
        ) : page === 'tenants' ? (
          <Tenants />
        ) : page === 'rent' ? (
          <Rent />
        ) : page === 'expenses' ? (
          <Expenses />
        ) : page === 'complaints' ? (
          <Complaints />
        ) : page === 'reports' ? (
          <Reports />
        ) : page === 'settings' ? (
          <Settings />
        ) : (
          <DashboardHome userName={user?.name} onNavigate={go} />
        )}
      </main>

      {showMore && (
        <div className="fixed inset-0 z-40 bg-ink/35 lg:hidden" onClick={() => setShowMore(false)}>
          <div
            className="absolute inset-x-3 bottom-24 rounded-3xl border border-line bg-card p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-base font-extrabold">More</p>
              <button
                onClick={() => setShowMore(false)}
                aria-label="Close menu"
                className="grid h-9 w-9 place-items-center rounded-full bg-cream text-muted"
              >
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MOBILE_MORE.map((item) => (
                <button
                  key={item.key}
                  onClick={() => go(item.key)}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-sm font-bold ${
                    item.key === page ? 'bg-mint text-deep' : 'bg-cream text-ink'
                  }`}
                >
                  <item.icon size={19} />
                  {item.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 rounded-3xl border border-line bg-card/95 p-1.5 shadow-[0_12px_35px_rgba(47,74,60,0.16)] backdrop-blur lg:hidden">
        {MOBILE_MAIN.map((item) => (
          <button
            key={item.key}
            onClick={() => go(item.key)}
            className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-extrabold ${
              item.key === page ? 'bg-mint text-deep' : 'text-muted'
            }`}
          >
            <item.icon size={20} />
            {item.shortLabel}
          </button>
        ))}
        <button
          onClick={() => setShowMore((value) => !value)}
          className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-extrabold ${
            moreIsActive || showMore ? 'bg-mint text-deep' : 'text-muted'
          }`}
        >
          <Menu size={20} />
          More
        </button>
      </nav>
    </div>
  );
}
