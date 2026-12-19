import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Logo } from '../ui';

const POINTS = [
  [ShieldCheck, 'Payments you can trust', 'Tenants submit, owners verify. Nobody can mark rent paid on their own.'],
  [Building2, 'Everything in one place', 'Properties, invoices, repairs and receipts for every home.'],
  [MessageCircle, 'Talk in real time', 'Chat and live notifications keep everyone in the loop.'],
];

export default function AuthLayout({ title, subtitle, children, wide = false, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-50 via-white to-emerald-50 lg:block">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link to="/" aria-label="RentConnect home">
            <Logo size="lg" />
          </Link>
          <div>
            <h2 className="max-w-md text-4xl font-extrabold leading-tight">
              Renting, <span className="gradient-text">without the chaos.</span>
            </h2>
            <p className="mt-4 max-w-md text-lg text-slate-600">
              One calm place for owners and tenants to manage rent, repairs and conversations.
            </p>
            <ul className="mt-10 space-y-6">
              {POINTS.map(([Icon, t, d]) => (
                <li key={t} className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-card">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{t}</p>
                    <p className="text-sm text-slate-600">{d}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden /> Free and open source. No hidden fees.
          </p>
        </div>
      </aside>
      <main className="flex flex-col bg-white">
        <div className="flex items-center justify-between p-5 lg:hidden">
          <Link to="/" aria-label="RentConnect home">
            <Logo />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-10">
          <div className={wide ? 'w-full max-w-xl' : 'w-full max-w-md'}>
            <h1 className="text-3xl font-extrabold">{title}</h1>
            {subtitle && <p className="mt-2 text-slate-500">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 text-center text-sm text-slate-500">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
