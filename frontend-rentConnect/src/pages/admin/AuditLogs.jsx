import { useState } from 'react';
import { ChevronDown, ScrollText } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageSpinner,
  Pagination,
  Select,
} from '../../components/ui';
import { dateTime, titleCase } from '../../lib/format';
import { cn } from '../../lib/utils';

const ENTITIES = ['User', 'Property', 'RentInvoice', 'Payment', 'MaintenanceRequest'];

export default function AuditLogs() {
  const [p, set] = useUrlState({ page: '1', action: '', entityType: '', from: '', to: '' });
  const [open, setOpen] = useState(null);
  const q = useList('audit', '/admin/audit-logs', {
    page: p.page,
    limit: 20,
    action: p.action,
    entityType: p.entityType,
    from: p.from && new Date(`${p.from}T00:00:00`).toISOString(),
    to: p.to && new Date(`${p.to}T23:59:59`).toISOString(),
  });
  return (
    <>
      <PageHeader title="Audit log" subtitle="A tamper-evident record of sensitive actions. Secrets are never stored." />
      <Card className="mb-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Action contains">
            <Input placeholder="e.g. user.suspended" value={p.action} onChange={(e) => set({ action: e.target.value })} />
          </Field>
          <Field label="Entity">
            <Select value={p.entityType} onChange={(e) => set({ entityType: e.target.value })}>
              <option value="">All</option>
              {ENTITIES.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </Select>
          </Field>
          <Field label="From">
            <Input type="date" value={p.from} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          <Field label="To">
            <Input type="date" value={p.to} onChange={(e) => set({ to: e.target.value })} />
          </Field>
        </div>
      </Card>
      <Card>
        {q.isLoading ? (
          <PageSpinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.data.items.length === 0 ? (
          <EmptyState icon={ScrollText} title="No audit entries" text="Try a different filter." />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {q.data.items.map((a) => (
                <li key={a._id}>
                  <button
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-slate-50"
                    aria-expanded={open === a._id}
                    onClick={() => setOpen(open === a._id ? null : a._id)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{a.action}</code>
                        <Badge tone="slate">{a.entityType}</Badge>
                      </span>
                      <span className="mt-1 block text-sm text-slate-600">
                        {a.actor?.name || 'System'} <span className="text-slate-400">({titleCase(a.actorRole || 'system')})</span>
                        {a.ipAddress && <span className="text-slate-400"> · {a.ipAddress}</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{dateTime(a.createdAt)}</span>
                    <ChevronDown
                      className={cn('h-4 w-4 shrink-0 text-slate-400 transition', open === a._id && 'rotate-180')}
                      aria-hidden
                    />
                  </button>
                  {open === a._id && (
                    <pre className="mx-5 mb-4 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">
                      {JSON.stringify({ entityId: a.entityId, changes: a.changes ?? null }, null, 2)}
                    </pre>
                  )}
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
