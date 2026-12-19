import { useNavigate } from 'react-router-dom';
import { Contact } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { Card, DataTable, EmptyState, ErrorState, PageHeader, PageSpinner, Pagination, Avatar } from '../../components/ui';
import { dateShort } from '../../lib/format';

export default function Tenants() {
  const nav = useNavigate();
  const [p, set] = useUrlState({ page: '1' });
  const q = useList('tenants', '/tenants', { page: p.page, limit: 20 });
  return (
    <>
      <PageHeader title="Tenants" subtitle="Everyone currently renting one of your properties." />
      <Card>
        {q.isLoading ? (
          <PageSpinner />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.data.items.length === 0 ? (
          <EmptyState icon={Contact} title="No active tenants" text="Open a property and add a registered tenant by email." />
        ) : (
          <>
            <DataTable
              caption="Active tenants"
              rows={q.data.items}
              onRowClick={(r) => nav(`/app/tenants/${r.tenant?._id}`)}
              columns={[
                {
                  key: 'n',
                  header: 'Tenant',
                  render: (r) => (
                    <span className="flex items-center gap-3">
                      <Avatar name={r.tenant?.name} size="sm" />
                      <span>
                        <span className="block font-semibold text-slate-900">{r.tenant?.name}</span>
                        <span className="block text-xs text-slate-500">{r.tenant?.email}</span>
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'p',
                  header: 'Property',
                  render: (r) => (
                    <>
                      <span className="font-medium">{r.property?.title}</span>
                      <span className="block text-xs text-slate-500">{r.property?.address}</span>
                    </>
                  ),
                },
                { key: 'ph', header: 'Phone', render: (r) => r.tenant?.phone || '—' },
                { key: 's', header: 'Since', render: (r) => dateShort(r.startDate) },
              ]}
            />
            <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
          </>
        )}
      </Card>
    </>
  );
}
