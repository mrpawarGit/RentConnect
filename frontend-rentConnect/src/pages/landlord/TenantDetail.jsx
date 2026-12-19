import { Link, useParams } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { useResource } from '../../hooks/useApi';
import {
  Avatar,
  Badge,
  Card,
  CardHeader,
  DataTable,
  ErrorState,
  PageHeader,
  PageSpinner,
  StatusBadge,
} from '../../components/ui';
import { PAYMENT_STATUS } from '../../lib/constants';
import { dateShort, money } from '../../lib/format';

export default function TenantDetail() {
  const { id } = useParams();
  const q = useResource('tenants', `/tenants/${id}`);
  if (q.isLoading) return <PageSpinner />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { tenant, tenancies, payments } = q.data;
  return (
    <>
      <PageHeader
        back={{ to: '/app/tenants', label: 'All tenants' }}
        title={tenant.name}
        subtitle="Tenancy and payment history for your properties."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit p-6">
          <div className="flex items-center gap-4">
            <Avatar name={tenant.name} size="lg" />
            <div>
              <p className="text-lg font-bold text-slate-900">{tenant.name}</p>
              <p className="text-sm text-slate-500">Member since {dateShort(tenant.createdAt)}</p>
            </div>
          </div>
          <div className="mt-5 space-y-2 text-sm">
            <a className="flex items-center gap-2 text-brand-600 hover:underline" href={`mailto:${tenant.email}`}>
              <Mail className="h-4 w-4" aria-hidden />
              {tenant.email}
            </a>
            {tenant.phone && (
              <a className="flex items-center gap-2 text-brand-600 hover:underline" href={`tel:${tenant.phone}`}>
                <Phone className="h-4 w-4" aria-hidden />
                {tenant.phone}
              </a>
            )}
          </div>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Tenancies" />
            <DataTable
              caption="Tenancies"
              rows={tenancies}
              columns={[
                {
                  key: 'p',
                  header: 'Property',
                  render: (t) => (
                    <Link className="font-semibold text-brand-700 hover:underline" to={`/app/properties/${t.property?._id}`}>
                      {t.property?.title}
                    </Link>
                  ),
                },
                { key: 'f', header: 'From', render: (t) => dateShort(t.startDate) },
                { key: 'u', header: 'Until', render: (t) => (t.endDate ? dateShort(t.endDate) : 'Present') },
                {
                  key: 's',
                  header: 'Status',
                  render: (t) => (
                    <Badge tone={t.status === 'active' ? 'green' : 'slate'}>{t.status === 'active' ? 'Active' : 'Ended'}</Badge>
                  ),
                },
              ]}
            />
          </Card>
          <Card>
            <CardHeader title="Payment history" />
            {payments.length ? (
              <DataTable
                caption="Payments"
                rows={payments}
                columns={[
                  { key: 'd', header: 'Date', render: (p) => dateShort(p.createdAt) },
                  { key: 'a', header: 'Amount', render: (p) => money(p.amount) },
                  { key: 'm', header: 'Method', render: (p) => p.method?.replace('_', ' ') },
                  { key: 's', header: 'Status', render: (p) => <StatusBadge map={PAYMENT_STATUS} value={p.status} /> },
                  {
                    key: 'i',
                    header: '',
                    render: (p) => (
                      <Link className="text-sm font-semibold text-brand-600 hover:underline" to={`/app/invoices/${p.invoice}`}>
                        Invoice
                      </Link>
                    ),
                  },
                ]}
              />
            ) : (
              <p className="p-6 text-sm text-slate-500">No payments yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
