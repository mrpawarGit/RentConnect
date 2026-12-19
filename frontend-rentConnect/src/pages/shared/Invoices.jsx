import { Link, useNavigate } from 'react-router-dom';
import { Plus, Receipt } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useAuth } from '../../context/AuthContext';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  PageSpinner,
  Pagination,
  StatusBadge,
} from '../../components/ui';
import { INVOICE_STATUS } from '../../lib/constants';
import { cn } from '../../lib/utils';
import { dateShort, daysUntil, money, monthLabel } from '../../lib/format';

const CHIPS = [
  ['', 'All'],
  ['unpaid', 'Unpaid'],
  ['overdue', 'Overdue'],
  ['pending_verification', 'Awaiting verification'],
  ['delayed', 'Delay requested'],
  ['paid', 'Paid'],
];

export default function Invoices() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [p, set] = useUrlState({ page: '1', status: '', billingMonth: '' });
  const q = useList('invoices', '/invoices', { page: p.page, limit: 15, status: p.status, billingMonth: p.billingMonth });
  const tenant = user.role === 'tenant';
  const columns = [
    {
      key: 'n',
      header: 'Invoice',
      render: (r) => (
        <>
          <span className="font-semibold text-slate-900">{r.invoiceNumber}</span>
          <span className="block text-xs text-slate-500">{monthLabel(r.billingMonth)}</span>
        </>
      ),
    },
    { key: 'p', header: 'Property', render: (r) => r.property?.title },
    !tenant && { key: 't', header: 'Tenant', render: (r) => r.tenant?.name },
    {
      key: 'd',
      header: 'Due',
      render: (r) => {
        const d = daysUntil(r.dueDate);
        return (
          <>
            <span>{dateShort(r.dueDate)}</span>
            {['unpaid', 'delayed'].includes(r.status) && d != null && d >= 0 && d <= 3 && (
              <span className="block text-xs font-semibold text-amber-600">
                {d === 0 ? 'Due today' : `In ${d} day${d > 1 ? 's' : ''}`}
              </span>
            )}
          </>
        );
      },
    },
    { key: 'a', header: 'Amount', className: 'font-semibold', render: (r) => money(r.amount, r.currency) },
    { key: 's', header: 'Status', render: (r) => <StatusBadge map={INVOICE_STATUS} value={r.status} /> },
  ].filter(Boolean);
  return (
    <>
      <PageHeader
        title={tenant ? 'Rent & invoices' : 'Invoices'}
        subtitle={
          tenant
            ? 'See what you owe, pay and download receipts.'
            : user.role === 'admin'
              ? 'All invoices on the platform.'
              : 'Create invoices and review payments.'
        }
        actions={
          user.role === 'landlord' && (
            <Button as={Link} to="/app/invoices/new" icon={Plus}>
              New invoice
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {CHIPS.map(([v, l]) => (
            <button
              key={v}
              onClick={() => set({ status: v })}
              aria-pressed={p.status === v}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-semibold ring-1 ring-inset transition',
                p.status === v
                  ? 'bg-brand-600 text-white ring-brand-600'
                  : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'
              )}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="ml-auto w-44">
          <Input
            type="month"
            aria-label="Billing month"
            value={p.billingMonth}
            onChange={(e) => set({ billingMonth: e.target.value })}
          />
        </div>
      </div>
      <Card>
        {q.isLoading ? (
          <PageSpinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.data.items.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No invoices found"
            text={
              p.status || p.billingMonth
                ? 'Try a different filter.'
                : tenant
                  ? 'Invoices from your landlord will appear here.'
                  : 'Create your first invoice to get started.'
            }
            action={
              user.role === 'landlord' &&
              !p.status && (
                <Button as={Link} to="/app/invoices/new" icon={Plus}>
                  New invoice
                </Button>
              )
            }
          />
        ) : (
          <>
            <DataTable
              caption="Invoices"
              rows={q.data.items}
              columns={columns}
              onRowClick={(r) => nav(`/app/invoices/${r._id}`)}
            />
            <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
          </>
        )}
      </Card>
    </>
  );
}
