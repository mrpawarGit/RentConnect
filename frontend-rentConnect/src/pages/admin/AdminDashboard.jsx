import { Link } from 'react-router-dom';
import { AlertTriangle, Building2, Home, ReceiptText, ShieldCheck, UserPlus, Users, Wallet, Wrench } from 'lucide-react';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { Alert, ErrorState, PageHeader, StatCard } from '../../components/ui';
import { RentChart, LineSeries } from '../../components/charts';
import { DashSkeleton, SectionCard, greeting } from '../shared/common';
import { money } from '../../lib/format';

export default function AdminDashboard() {
  const { user } = useAuth();
  const q = useResource('dashboard', '/dashboard/admin');
  if (q.isLoading) return <DashSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const d = q.data;
  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} subtitle="Platform overview, live from the database." />
      {d.users.pendingOwnerRequests > 0 && (
        <Alert tone="purple" className="mb-6">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>{d.users.pendingOwnerRequests}</strong> owner access request{d.users.pendingOwnerRequests > 1 ? 's' : ''}{' '}
              waiting for your review.
            </span>
            <Link to="/app/owner-requests" className="font-semibold underline">
              Review now
            </Link>
          </span>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total users"
          value={d.users.total}
          hint={`${d.users.active} active · ${d.users.suspended} suspended`}
          to="/app/users"
        />
        <StatCard
          icon={ShieldCheck}
          tone="green"
          label="Landlords / Tenants"
          value={`${d.users.landlords} / ${d.users.tenants}`}
          hint={`${d.users.admins} admin${d.users.admins === 1 ? '' : 's'}`}
        />
        <StatCard
          icon={Building2}
          tone="blue"
          label="Properties"
          value={d.properties.total}
          hint={`${d.properties.occupied} occupied · ${d.properties.vacant} vacant`}
          to="/app/properties"
        />
        <StatCard
          icon={UserPlus}
          tone="purple"
          label="Owner requests"
          value={d.users.pendingOwnerRequests}
          hint="Awaiting review"
          to="/app/owner-requests"
        />
        <StatCard
          icon={Wallet}
          tone="green"
          label="Total collected"
          value={money(d.collections.totalCollected)}
          hint={`${d.collections.verifiedPayments} verified payments`}
          to="/app/payments"
        />
        <StatCard
          icon={ReceiptText}
          tone="amber"
          label="Outstanding rent"
          value={money(d.invoices.outstandingAmount)}
          hint={`${d.invoices.unpaid + d.invoices.delayed} unpaid · ${d.invoices.pendingVerification} awaiting verification`}
          to="/app/invoices"
        />
        <StatCard
          icon={AlertTriangle}
          tone="red"
          label="Overdue invoices"
          value={d.invoices.overdue}
          hint={`${d.invoices.paid} paid of ${d.invoices.total}`}
          to="/app/invoices?status=overdue"
        />
        <StatCard
          icon={Wrench}
          tone="amber"
          label="Maintenance"
          value={`${d.maintenance.pending} pending`}
          hint={`${d.maintenance.inProgress} in progress · ${d.maintenance.completed} completed`}
          to="/app/maintenance"
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <SectionCard title="Rent: invoiced vs collected" className="lg:col-span-2">
          {d.monthly.rent.length ? (
            <RentChart data={d.monthly.rent} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">No invoices yet.</p>
          )}
        </SectionCard>
        <SectionCard title="New registrations">
          {d.monthly.registrations.length ? (
            <LineSeries data={d.monthly.registrations} xKey="month" yKey="users" name="New users" />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">No data yet.</p>
          )}
        </SectionCard>
      </div>
      <p className="mt-6 flex items-center gap-2 text-xs text-slate-400">
        <Home className="h-3.5 w-3.5" aria-hidden />
        All numbers are calculated from the database in real time.
      </p>
    </>
  );
}
