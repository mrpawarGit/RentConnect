import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Home,
  MessageCircle,
  Phone,
  Mail,
  Plus,
  Receipt,
  Wrench,
} from 'lucide-react';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { Alert, Button, ErrorState, PageHeader, StatCard, StatusBadge, Badge, EmptyState } from '../../components/ui';
import { DashSkeleton, SectionCard, ViewAll, greeting } from '../shared/common';
import { money, dateShort, daysUntil, timeAgo } from '../../lib/format';
import { MAINT_STATUS, PAYMENT_STATUS } from '../../lib/constants';

export default function TenantDashboard() {
  const { user } = useAuth();
  const q = useResource('dashboard', '/dashboard/tenant');
  if (q.isLoading) return <DashSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const d = q.data;
  const next = d.rent.nextInvoice;
  const days = daysUntil(d.rent.nextDueDate);
  const overdue = days != null && days < 0;
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        subtitle="Your rent, repairs and messages at a glance."
        actions={
          <Button as={Link} to="/app/maintenance/new" icon={Plus} variant="secondary">
            Report an issue
          </Button>
        }
      />
      {d.properties.length === 0 && (
        <Alert tone="info" title="You're not assigned to a property yet" className="mb-6">
          Ask your landlord to add you using the email you signed up with ({user.email}). Once they do, your invoices and tools
          appear here.
        </Alert>
      )}
      {next && (
        <div
          className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 ring-1 ${overdue ? 'bg-rose-50 ring-rose-200' : 'bg-brand-50 ring-brand-200'}`}
        >
          <div className="flex items-center gap-4">
            <span
              className={`grid h-12 w-12 place-items-center rounded-2xl ${overdue ? 'bg-rose-100 text-rose-600' : 'bg-brand-100 text-brand-600'}`}
            >
              {overdue ? <AlertTriangle className="h-6 w-6" aria-hidden /> : <CalendarClock className="h-6 w-6" aria-hidden />}
            </span>
            <div>
              <p className="text-sm font-medium text-slate-600">{overdue ? 'Overdue rent' : 'Next rent due'}</p>
              <p className="text-xl font-extrabold text-slate-900">
                {money(next.amount, next.currency)}{' '}
                <span className="text-base font-semibold text-slate-500">· {dateShort(next.dueDate)}</span>
              </p>
              <p className={`text-sm font-semibold ${overdue ? 'text-rose-600' : 'text-brand-700'}`}>
                {overdue
                  ? `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`
                  : days === 0
                    ? 'Due today'
                    : `Due in ${days} day${days === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>
          <Button as={Link} to={`/app/invoices/${next._id}`}>
            View & pay
          </Button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Receipt}
          tone="amber"
          label="Pending invoices"
          value={d.rent.pendingInvoices}
          hint={money(d.rent.outstandingAmount) + ' outstanding'}
          to="/app/invoices"
        />
        <StatCard
          icon={CheckCircle2}
          tone="green"
          label="Paid invoices"
          value={d.rent.paidInvoices}
          to="/app/invoices?status=paid"
        />
        <StatCard
          icon={ClipboardCheck}
          tone="purple"
          label="Awaiting verification"
          value={d.rent.pendingVerification}
          to="/app/invoices?status=pending_verification"
        />
        <StatCard icon={MessageCircle} tone="blue" label="Unread messages" value={d.unreadMessages} to="/app/chat" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <SectionCard title="My home" action={<ViewAll to="/app/properties" />}>
          {d.properties.length === 0 ? (
            <EmptyState icon={Home} title="No home yet" />
          ) : (
            <ul className="space-y-4">
              {d.properties.map((p) => (
                <li key={p._id} className="rounded-xl border border-slate-100 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">{p.title}</p>
                      <p className="text-sm text-slate-500">{p.address}</p>
                    </div>
                    <Badge tone="brand">{money(p.rentAmount)}/mo</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
                    <span className="font-semibold">Landlord: {p.landlord?.name}</span>
                    {p.landlord?.phone && (
                      <a
                        className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                        href={`tel:${p.landlord.phone}`}
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        {p.landlord.phone}
                      </a>
                    )}
                    {p.landlord?.email && (
                      <a
                        className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                        href={`mailto:${p.landlord.email}`}
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden />
                        Email
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Recent payments" action={<ViewAll to="/app/payments" />}>
          {d.paymentHistory.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.paymentHistory.slice(0, 5).map((p) => (
                <li key={p._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span>
                    <span className="font-semibold text-slate-900">{p.invoice?.invoiceNumber}</span>
                    <span className="block text-xs text-slate-500">{dateShort(p.createdAt)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold">{money(p.amount)}</span>
                    <StatusBadge map={PAYMENT_STATUS} value={p.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title={`Maintenance (${d.maintenance.open} open)`} action={<ViewAll to="/app/maintenance" />}>
          {d.maintenance.recentUpdates.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No requests yet. Something broken?{' '}
              <Link className="font-semibold text-brand-600" to="/app/maintenance/new">
                Report it
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.maintenance.recentUpdates.map((m) => (
                <li key={m._id}>
                  <Link
                    to={`/app/maintenance/${m._id}`}
                    className="flex items-center justify-between gap-3 py-3 text-sm hover:text-brand-700"
                  >
                    <span>
                      <span className="font-semibold capitalize text-slate-900">{m.category}</span>
                      <span className="block text-xs text-slate-500">
                        {m.property?.title} · {timeAgo(m.updatedAt)}
                      </span>
                    </span>
                    <StatusBadge map={MAINT_STATUS} value={m.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard
          title={`Notifications${d.notifications.unread ? ` (${d.notifications.unread} new)` : ''}`}
          action={<ViewAll to="/app/notifications" />}
        >
          {d.notifications.recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Nothing new.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.notifications.recent.map((n) => (
                <li key={n._id} className="py-3 text-sm">
                  <p className={n.isRead ? 'text-slate-700' : 'font-semibold text-slate-900'}>{n.title}</p>
                  <p className="text-xs text-slate-500">
                    {n.message} · {timeAgo(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </>
  );
}
