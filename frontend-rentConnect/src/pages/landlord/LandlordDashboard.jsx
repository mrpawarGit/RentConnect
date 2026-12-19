import { Link } from 'react-router-dom';
import { AlertTriangle, Building2, CalendarClock, ClipboardCheck, Contact, Plus, Receipt, Wallet, Wrench } from 'lucide-react';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { Button, EmptyState, ErrorState, PageHeader, StatCard, StatusBadge } from '../../components/ui';
import { RentChart } from '../../components/charts';
import { DashSkeleton, SectionCard, ViewAll, greeting } from '../shared/common';
import { money, dateShort, timeAgo, monthLabel, titleCase } from '../../lib/format';
import { INVOICE_STATUS } from '../../lib/constants';

export default function LandlordDashboard() {
  const { user } = useAuth();
  const q = useResource('dashboard', '/dashboard/landlord');
  if (q.isLoading) return <DashSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const d = q.data;
  const actions = [
    d.rent.pendingVerification > 0 && {
      icon: ClipboardCheck,
      tone: 'purple',
      t: `${d.rent.pendingVerification} payment${d.rent.pendingVerification > 1 ? 's' : ''} to verify`,
      to: '/app/invoices?status=pending_verification',
    },
    d.rent.pendingDelayRequests > 0 && {
      icon: CalendarClock,
      tone: 'amber',
      t: `${d.rent.pendingDelayRequests} delay request${d.rent.pendingDelayRequests > 1 ? 's' : ''}`,
      to: '/app/invoices?status=delayed',
    },
    d.rent.overdueInvoices > 0 && {
      icon: AlertTriangle,
      tone: 'red',
      t: `${d.rent.overdueInvoices} overdue invoice${d.rent.overdueInvoices > 1 ? 's' : ''}`,
      to: '/app/invoices?status=overdue',
    },
    d.maintenance.pending > 0 && {
      icon: Wrench,
      tone: 'amber',
      t: `${d.maintenance.pending} new repair request${d.maintenance.pending > 1 ? 's' : ''}`,
      to: '/app/maintenance?status=pending',
    },
  ].filter(Boolean);
  const TONE = {
    purple: 'bg-violet-50 text-violet-700 ring-violet-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    red: 'bg-rose-50 text-rose-700 ring-rose-200',
  };
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        subtitle={`Here's how your rentals are doing in ${monthLabel(d.rent.month)}.`}
        actions={
          <>
            <Button as={Link} to="/app/properties/new" icon={Plus} variant="secondary">
              Add property
            </Button>
            <Button as={Link} to="/app/invoices/new" icon={Receipt}>
              New invoice
            </Button>
          </>
        }
      />
      {actions.length > 0 && (
        <section aria-label="Needs your attention" className="mb-6">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Needs your attention</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {actions.map((a) => (
              <Link
                key={a.t}
                to={a.to}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold ring-1 transition hover:-translate-y-0.5 hover:shadow-card ${TONE[a.tone]}`}
              >
                <a.icon className="h-5 w-5" aria-hidden />
                {a.t}
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Building2}
          label="Properties"
          value={d.properties.total}
          hint={`${d.properties.occupied} occupied · ${d.properties.vacant} vacant`}
          to="/app/properties"
        />
        <StatCard icon={Contact} tone="blue" label="Active tenants" value={d.tenants.total} to="/app/tenants" />
        <StatCard
          icon={Wallet}
          tone="green"
          label="Collected this month"
          value={money(d.rent.collectedThisMonth)}
          hint={`of ${money(d.rent.expectedThisMonth)} expected`}
        />
        <StatCard
          icon={Receipt}
          tone="amber"
          label="Outstanding rent"
          value={money(d.rent.outstanding)}
          hint={`${d.rent.overdueInvoices} overdue`}
          to="/app/invoices"
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <SectionCard title="Rent, last months" className="lg:col-span-2">
          {d.monthly.length ? (
            <RentChart data={d.monthly} />
          ) : (
            <EmptyState
              icon={Receipt}
              title="No invoices yet"
              text="Create your first invoice to see income trends here."
              action={
                <Button as={Link} to="/app/invoices/new" size="sm">
                  Create invoice
                </Button>
              }
            />
          )}
        </SectionCard>
        <SectionCard title="Recent activity">
          {d.recentActivity.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Activity will appear here.</p>
          ) : (
            <ul className="space-y-4">
              {d.recentActivity.map((a, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-hidden />
                  <div>
                    <p className="font-semibold text-slate-800">{titleCase(a.type)}</p>
                    <p className="text-slate-500">
                      {[a.tenant, a.property, a.amount != null && money(a.amount)].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs text-slate-400">{timeAgo(a.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
      <SectionCard title="Recently created invoices" action={<ViewAll to="/app/invoices" />} className="mt-6">
        {d.recentInvoices.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No invoices yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {d.recentInvoices.map((i) => (
              <li key={i._id}>
                <Link
                  to={`/app/invoices/${i._id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-brand-700"
                >
                  <span>
                    <span className="font-semibold text-slate-900">{i.invoiceNumber}</span>
                    <span className="block text-xs text-slate-500">
                      {i.tenant?.name} · {i.property?.title} · due {dateShort(i.dueDate)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold">{money(i.amount, i.currency)}</span>
                    <StatusBadge map={INVOICE_STATUS} value={i.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
