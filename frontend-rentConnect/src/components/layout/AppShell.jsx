import { useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Building2,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Receipt,
  UserCircle,
  UserPlus,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Wrench,
  X,
  KeyRound,
  Home,
  Contact,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { api } from '../../api/client';
import { Avatar, Dropdown, Logo, MenuItem } from '../ui';
import NotificationBell from './NotificationBell';
import { ROLES } from '../../lib/constants';
import { cn } from '../../lib/utils';

const NAV = {
  admin: [
    ['/app', 'Dashboard', LayoutDashboard, true],
    ['/app/owner-requests', 'Owner requests', UserPlus],
    ['/app/users', 'Users', Users],
    ['/app/properties', 'Properties', Building2],
    ['/app/invoices', 'Invoices', Receipt],
    ['/app/payments', 'Payments', Wallet],
    ['/app/maintenance', 'Maintenance', Wrench],
    ['/app/reports', 'Reports', BarChart3],
    ['/app/audit-logs', 'Audit log', History],
  ],
  landlord: [
    ['/app', 'Dashboard', LayoutDashboard, true],
    ['/app/properties', 'Properties', Building2],
    ['/app/tenants', 'Tenants', Contact],
    ['/app/invoices', 'Invoices', Receipt],
    ['/app/payments', 'Payments', Wallet],
    ['/app/maintenance', 'Maintenance', Wrench],
    ['/app/chat', 'Messages', MessageCircle, false, 'chat'],
    ['/app/reports', 'Reports', BarChart3],
  ],
  tenant: [
    ['/app', 'Dashboard', LayoutDashboard, true],
    ['/app/properties', 'My home', Home],
    ['/app/invoices', 'Rent & invoices', Receipt],
    ['/app/payments', 'Payment history', Wallet],
    ['/app/maintenance', 'Maintenance', Wrench],
    ['/app/chat', 'Messages', MessageCircle, false, 'chat'],
    ['/app/reports', 'Reports', BarChart3],
  ],
};

function SideNav({ items, onNavigate, unreadChat }) {
  return (
    <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {items.map(([to, label, Icon, end, badge]) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
              isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            )
          }
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden />
          <span className="flex-1">{label}</span>
          {badge === 'chat' && unreadChat > 0 && (
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white">{unreadChat}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const items = NAV[user.role] || [];
  const chatUnread = useQuery({
    queryKey: ['chat', 'unread'],
    queryFn: async () => (await api.get('/chat/unread')).data.data,
    enabled: user.role !== 'admin',
    refetchInterval: 120000,
  });

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between px-5">
        <Link to="/app" aria-label="RentConnect home">
          <Logo />
        </Link>
        <button
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <SideNav items={items} onNavigate={() => setOpen(false)} unreadChat={chatUnread.data?.total || 0} />
      <div className="border-t border-slate-100 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{ROLES[user.role]}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fadeUp shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6">
          <button
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          {user.role !== 'admin' && (
            <span
              className={cn(
                'hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex',
                connected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              )}
              role="status"
            >
              {connected ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}
              {connected ? 'Live' : 'Reconnecting…'}
            </span>
          )}
          <NotificationBell />
          <Dropdown
            label="Account menu"
            trigger={
              <span className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-slate-100">
                <Avatar name={user.name} size="sm" />
                <span className="hidden max-w-[10rem] truncate text-sm font-semibold text-slate-800 sm:block">{user.name}</span>
              </span>
            }
          >
            <div className="border-b border-slate-100 px-3 py-2">
              <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <MenuItem as={Link} to="/app/profile" icon={UserCircle}>
              My profile
            </MenuItem>
            <MenuItem as={Link} to="/app/profile#security" icon={KeyRound}>
              Password & security
            </MenuItem>
            <MenuItem as={Link} to="/app/notifications" icon={ClipboardList}>
              Notifications
            </MenuItem>
            <MenuItem icon={LogOut} danger onClick={logout}>
              Sign out
            </MenuItem>
          </Dropdown>
        </header>
        <main
          id="main"
          key={loc.pathname.split('/').slice(0, 3).join('/')}
          className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
export { FileText };
