import { useNavigate, Link } from 'react-router-dom';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileText,
  MessageCircle,
  User,
  Wallet,
  Wrench,
  Home,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { NOTIFICATION_META } from '../../lib/constants';
import { notificationLink } from '../../lib/notificationLinks';
import { timeAgo } from '../../lib/format';
import { cn } from '../../lib/utils';
import { Dropdown, Spinner } from '../ui';

export const NOTIF_ICON = {
  user: User,
  home: Home,
  receipt: FileText,
  clock: Clock,
  alert: AlertTriangle,
  wallet: Wallet,
  check: CheckCircle2,
  x: XCircle,
  wrench: Wrench,
  chat: MessageCircle,
};
const TONE = {
  blue: 'bg-sky-50 text-sky-600',
  green: 'bg-emerald-50 text-emerald-600',
  red: 'bg-rose-50 text-rose-600',
  amber: 'bg-amber-50 text-amber-600',
  purple: 'bg-violet-50 text-violet-600',
};

export function NotifIcon({ type }) {
  const m = NOTIFICATION_META[type] || { icon: 'chat', tone: 'blue' };
  const Icon = NOTIF_ICON[m.icon] || Bell;
  return (
    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', TONE[m.tone])}>
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

export function useUnread() {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => (await api.get('/notifications/unread-count')).data.data,
    refetchInterval: 120000,
  });
}

export default function NotificationBell() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data } = useUnread();
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: ['notifications', 'list', 'recent'],
    queryFn: async () => (await api.get('/notifications', { params: { limit: 6 } })).data.data,
    enabled: open,
  });
  const read = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const readAll = useMutation({
    mutationFn: () => api.patch('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const unread = data?.unread || 0;

  return (
    <Dropdown
      label={`Notifications${unread ? `, ${unread} unread` : ''}`}
      trigger={
        <span
          onClick={() => setOpen(true)}
          className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100"
        >
          <Bell className="h-5 w-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid min-h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </span>
      }
    >
      <div className="w-[min(22rem,calc(100vw-2rem))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-3 py-2">
          <p className="text-sm font-bold text-slate-900">Notifications</p>
          {unread > 0 && (
            <button
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
              onClick={() => readAll.mutate()}
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {list.isLoading && (
            <div className="grid place-items-center py-8">
              <Spinner />
            </div>
          )}
          {list.data?.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-500">You're all caught up.</p>}
          {list.data?.map((n) => (
            <button
              key={n._id}
              onClick={() => {
                if (!n.isRead) read.mutate(n._id);
                setOpen(false);
                nav(notificationLink(n, user.role));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
              }}
              className={cn(
                'flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50',
                !n.isRead && 'bg-brand-50/40'
              )}
            >
              <NotifIcon type={n.type} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900">{n.title}</span>
                  {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="unread" />}
                </span>
                <span className="line-clamp-2 text-xs text-slate-600">{n.message}</span>
                <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
        <Link
          to="/app/notifications"
          className="mt-1 block rounded-lg border-t border-slate-100 px-3 py-2.5 text-center text-sm font-semibold text-brand-600 hover:bg-slate-50"
        >
          View all notifications
        </Link>
      </div>
    </Dropdown>
  );
}
