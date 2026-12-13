import {
  BarChart3,
  BedDouble,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MessageSquareWarning,
  Settings as SettingsIcon,
  Users,
  Wallet,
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

const NAV: { label: string; icon: typeof LayoutDashboard; key?: PageKey }[] = [
  { label: 'Dashboard', icon: LayoutDashboard, key: 'dashboard' },
  { label: 'Rooms & Beds', icon: BedDouble, key: 'rooms' },
  { label: 'Tenants', icon: Users, key: 'tenants' },
  { label: 'Rent & Payments', icon: IndianRupee, key: 'rent' },
  { label: 'Expenses', icon: Wallet, key: 'expenses' },
  { label: 'Complaints', icon: MessageSquareWarning, key: 'complaints' },
  { label: 'Reports', icon: BarChart3, key: 'reports' },
  { label: 'Settings', icon: SettingsIcon, key: 'settings' },
];

export default function Dashboard({
  page,
  onNavigate,
}: {
  page: PageKey;
  onNavigate: (page: PageKey) => void;
}) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  if (user?.role === 'tenant') return <TenantPortal />;

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl gap-6 px-4 py-5 sm:px-6">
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
            <a
              key={item.label}
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (item.key) onNavigate(item.key);
              }}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold ${
                item.key === page
                  ? 'bg-mint text-deep'
                  : item.key
                    ? 'text-muted hover:bg-cream'
                    : 'cursor-default text-muted/50'
              }`}
            >
              <item.icon size={18} />
              {item.label}
              {!item.key && (
                <span className="ml-auto text-[10px] font-extrabold uppercase tracking-wide">
                  Soon
                </span>
              )}
            </a>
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
          <DashboardHome userName={user?.name} onNavigate={onNavigate} />
        )}
      </main>
    </div>
  );
}
