import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../api/errors';
import { Button, Card, EmptyState, ErrorState, PageHeader, PageSpinner, Pagination, Tabs } from '../../components/ui';
import { NotifIcon } from '../../components/layout/NotificationBell';
import { notificationLink } from '../../lib/notificationLinks';
import { cn } from '../../lib/utils';
import { timeAgo } from '../../lib/format';

export default function Notifications() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [p, set] = useUrlState({ page: '1', tab: 'all' });
  const q = useList('notifications', '/notifications', { page: p.page, limit: 15, unread: p.tab === 'unread' ? 'true' : '' });
  const inval = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const read = useMutation({ mutationFn: (id) => api.patch(`/notifications/${id}/read`), onSuccess: inval });
  const readAll = useMutation({
    mutationFn: () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      toast.success('All caught up');
      inval();
    },
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/notifications/${id}`),
    onSuccess: inval,
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Everything that happened, live."
        actions={
          <Button variant="secondary" icon={CheckCheck} loading={readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        }
      />
      <div className="mb-5">
        <Tabs
          value={p.tab}
          onChange={(v) => set({ tab: v })}
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
        />
      </div>
      <Card>
        {q.isLoading ? (
          <PageSpinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.data.items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={p.tab === 'unread' ? 'No unread notifications' : 'Nothing here yet'}
            text="Updates about rent, repairs and messages will show up here."
          />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {q.data.items.map((n) => (
                <li key={n._id} className={cn('group flex items-start gap-4 px-5 py-4', !n.isRead && 'bg-brand-50/40')}>
                  <NotifIcon type={n.type} />
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      if (!n.isRead) read.mutate(n._id);
                      nav(notificationLink(n, user.role));
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('text-sm text-slate-900', !n.isRead && 'font-bold')}>{n.title}</span>
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-brand-500" aria-label="Unread" />}
                    </span>
                    <span className="block text-sm text-slate-600">{n.message}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                  </button>
                  <button
                    onClick={() => del.mutate(n._id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                    aria-label={`Delete notification: ${n.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
          </>
        )}
      </Card>
    </>
  );
}
