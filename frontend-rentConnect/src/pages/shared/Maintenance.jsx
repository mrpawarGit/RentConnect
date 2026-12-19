import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutGrid, List, Plus, Wrench } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useAuth } from '../../context/AuthContext';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSpinner,
  Pagination,
  Select,
  StatusBadge,
} from '../../components/ui';
import { MAINT_CATEGORIES, MAINT_STATUS, MAINT_STATUSES, URGENCY } from '../../lib/constants';
import { cn } from '../../lib/utils';
import { timeAgo, titleCase } from '../../lib/format';

export const UrgencyBadge = ({ value }) => <Badge tone={URGENCY[value]?.[1] || 'slate'}>{URGENCY[value]?.[0] || value}</Badge>;
const BOARD = ['pending', 'reviewed', 'scheduled', 'in_progress', 'completed'];

function Board({ items, onOpen }) {
  return (
    <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-5" style={{ minWidth: 0 }}>
      {BOARD.map((s) => {
        const col = items.filter((i) => i.status === s);
        return (
          <section key={s} aria-label={MAINT_STATUS[s][0]} className="min-w-[15rem] rounded-2xl bg-slate-100/70 p-3">
            <h3 className="mb-3 flex items-center justify-between px-1 text-sm font-bold text-slate-700">
              {MAINT_STATUS[s][0]}
              <span className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-500">{col.length}</span>
            </h3>
            <div className="space-y-3">
              {col.map((m) => (
                <button
                  key={m._id}
                  onClick={() => onOpen(m)}
                  className={cn(
                    'w-full rounded-xl border bg-white p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lift',
                    m.urgency === 'emergency' ? 'border-rose-300' : 'border-slate-200'
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-semibold capitalize text-slate-900">{m.category}</span>
                    <UrgencyBadge value={m.urgency} />
                  </div>
                  <p className="line-clamp-2 text-sm text-slate-600">{m.description}</p>
                  <p className="mt-2 text-xs text-slate-400">
                    {m.property?.title} · {m.tenant?.name}
                  </p>
                  <p className="text-xs text-slate-400">{timeAgo(m.createdAt)}</p>
                </button>
              ))}
              {col.length === 0 && <p className="px-1 py-4 text-center text-xs text-slate-400">Nothing here</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function Maintenance() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [view, setView] = useState('board');
  const [p, set] = useUrlState({ page: '1', status: '', urgency: '', category: '' });
  const isOwner = user.role === 'landlord';
  const board = isOwner && view === 'board';
  const q = useList('maintenance', '/maintenance', {
    page: board ? 1 : p.page,
    limit: board ? 100 : 15,
    status: board ? '' : p.status,
    urgency: p.urgency,
    category: p.category,
  });
  const open = (m) => nav(`/app/maintenance/${m._id}`);
  return (
    <>
      <PageHeader
        title="Maintenance"
        subtitle={user.role === 'tenant' ? 'Report problems and follow their progress.' : 'Repair requests from tenants.'}
        actions={
          <>
            {isOwner && (
              <div className="flex rounded-xl bg-slate-100 p-1" role="group" aria-label="View">
                <button
                  aria-pressed={view === 'board'}
                  onClick={() => setView('board')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-semibold',
                    view === 'board' ? 'bg-white shadow-sm' : 'text-slate-500'
                  )}
                >
                  <LayoutGrid className="inline h-4 w-4" aria-hidden /> Board
                </button>
                <button
                  aria-pressed={view === 'table'}
                  onClick={() => setView('table')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-semibold',
                    view === 'table' ? 'bg-white shadow-sm' : 'text-slate-500'
                  )}
                >
                  <List className="inline h-4 w-4" aria-hidden /> List
                </button>
              </div>
            )}
            {user.role === 'tenant' && (
              <Button as={Link} to="/app/maintenance/new" icon={Plus}>
                New request
              </Button>
            )}
          </>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {!board && (
          <Select aria-label="Status" value={p.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">All statuses</option>
            {MAINT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {MAINT_STATUS[s][0]}
              </option>
            ))}
          </Select>
        )}
        <Select aria-label="Urgency" value={p.urgency} onChange={(e) => set({ urgency: e.target.value })}>
          <option value="">Any urgency</option>
          {Object.entries(URGENCY).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <Select aria-label="Category" value={p.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">All categories</option>
          {MAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {titleCase(c)}
            </option>
          ))}
        </Select>
      </div>
      {q.isLoading ? (
        <PageSpinner />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={q.refetch} />
        </Card>
      ) : q.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wrench}
            title="No maintenance requests"
            text={
              user.role === 'tenant'
                ? 'Everything working? Great. If something breaks, report it here.'
                : 'Requests from your tenants will appear here.'
            }
            action={
              user.role === 'tenant' && (
                <Button as={Link} to="/app/maintenance/new" icon={Plus}>
                  Report an issue
                </Button>
              )
            }
          />
        </Card>
      ) : board ? (
        <Board items={q.data.items} onOpen={open} />
      ) : (
        <Card>
          <DataTable
            caption="Maintenance requests"
            rows={q.data.items}
            onRowClick={open}
            columns={[
              {
                key: 'c',
                header: 'Request',
                render: (r) => (
                  <>
                    <span className="font-semibold capitalize text-slate-900">{r.category}</span>
                    <span className="block max-w-xs truncate text-xs text-slate-500">{r.description}</span>
                  </>
                ),
              },
              { key: 'p', header: 'Property', render: (r) => r.property?.title },
              user.role !== 'tenant' && { key: 't', header: 'Tenant', render: (r) => r.tenant?.name },
              { key: 'u', header: 'Urgency', render: (r) => <UrgencyBadge value={r.urgency} /> },
              { key: 's', header: 'Status', render: (r) => <StatusBadge map={MAINT_STATUS} value={r.status} /> },
              { key: 'd', header: 'Reported', render: (r) => timeAgo(r.createdAt) },
            ].filter(Boolean)}
          />
          <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
        </Card>
      )}
    </>
  );
}
