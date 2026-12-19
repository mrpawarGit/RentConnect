import { useNavigate } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useAuth } from '../../context/AuthContext';
import {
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
import { PAYMENT_STATUS, PAY_METHODS } from '../../lib/constants';
import { dateShort, money, monthLabel } from '../../lib/format';

export default function Payments() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [p, set] = useUrlState({ page: '1', status: '' });
  const q = useList('payments', '/payments', { page: p.page, limit: 15, status: p.status });
  const tenant = user.role === 'tenant';
  return (
    <>
      <PageHeader
        title={tenant ? 'Payment history' : 'Payments'}
        subtitle="Every payment claim and its verification status."
        actions={
          <div className="w-48">
            <Select aria-label="Status" value={p.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">All statuses</option>
              {Object.entries(PAYMENT_STATUS).map(([k, [l]]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
        }
      />
      <Card>
        {q.isLoading ? (
          <PageSpinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.data.items.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No payments yet"
            text={tenant ? 'When you submit a payment it shows up here.' : 'Payment claims from tenants will appear here.'}
          />
        ) : (
          <>
            <DataTable
              caption="Payments"
              rows={q.data.items}
              onRowClick={(r) => nav(`/app/invoices/${r.invoice?._id || r.invoice}`)}
              columns={[
                { key: 'd', header: 'Submitted', render: (r) => dateShort(r.createdAt) },
                {
                  key: 'i',
                  header: 'Invoice',
                  render: (r) => (
                    <>
                      <span className="font-semibold text-slate-900">{r.invoice?.invoiceNumber}</span>
                      <span className="block text-xs text-slate-500">{monthLabel(r.invoice?.billingMonth)}</span>
                    </>
                  ),
                },
                !tenant && { key: 't', header: 'Tenant', render: (r) => r.tenant?.name },
                { key: 'm', header: 'Method', render: (r) => PAY_METHODS.find(([v]) => v === r.method)?.[1] || r.method },
                { key: 'a', header: 'Amount', className: 'font-semibold', render: (r) => money(r.amount) },
                { key: 's', header: 'Status', render: (r) => <StatusBadge map={PAYMENT_STATUS} value={r.status} /> },
              ].filter(Boolean)}
            />
            <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
          </>
        )}
      </Card>
    </>
  );
}
