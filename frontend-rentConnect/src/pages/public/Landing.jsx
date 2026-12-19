import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Contact,
  FileText,
  Home as HomeIcon,
  KeyRound,
  Lock,
  Menu,
  MessageCircle,
  Receipt,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Button, Logo } from '../../components/ui';
import { cn } from '../../lib/utils';

const NAV = [
  ['Features', '#features'],
  ['How it works', '#how'],
  ['Owners & tenants', '#roles'],
  ['Security', '#security'],
  ['FAQ', '#faq'],
];

/* ------------------------------------------------------------------ navbar */
function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <header
      className={cn(
        'sticky top-0 z-40 transition',
        scrolled ? 'border-b border-slate-200/70 bg-white/85 shadow-sm backdrop-blur' : 'bg-transparent'
      )}
    >
      <div className="section flex h-16 items-center justify-between">
        <a href="#top" aria-label="RentConnect home">
          <Logo />
        </a>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV.map(([l, h]) => (
            <a
              key={h}
              href={h}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              {l}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Button as={Link} to="/login" variant="ghost">
            Log in
          </Button>
          <Button as={Link} to="/register" icon={ArrowRight}>
            Get started
          </Button>
        </div>
        <button
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-2 md:hidden">
          {NAV.map(([l, h]) => (
            <a
              key={h}
              href={h}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-3 font-semibold text-slate-700 hover:bg-slate-50"
            >
              {l}
            </a>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button as={Link} to="/login" variant="secondary">
              Log in
            </Button>
            <Button as={Link} to="/register">
              Get started
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}

/* -------------------------------------------------------------- hero mock-up */
function HeroVisual() {
  const bars = [38, 52, 44, 66, 58, 82, 74];
  return (
    <div className="relative mx-auto w-full max-w-xl lg:max-w-none" aria-hidden>
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-tr from-brand-200/60 via-transparent to-emerald-200/60 blur-2xl" />
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lift">
        <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ml-3 rounded-md bg-white px-3 py-0.5 text-[11px] text-slate-400 ring-1 ring-slate-200">
            app.rentconnect.io/dashboard
          </span>
        </div>
        <div className="grid gap-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400">Good morning</p>
              <p className="text-lg font-bold text-slate-900">Your portfolio</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              All systems live
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Collected', '$12,480', 'text-emerald-600 bg-emerald-50'],
              ['Outstanding', '$2,150', 'text-amber-600 bg-amber-50'],
              ['Occupancy', '94%', 'text-brand-600 bg-brand-50'],
            ].map(([l, v, c]) => (
              <div key={l} className="rounded-2xl border border-slate-100 p-3">
                <span className={cn('mb-2 block h-6 w-6 rounded-lg', c)} />
                <p className="text-[11px] text-slate-400">{l}</p>
                <p className="text-lg font-bold text-slate-900">{v}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-slate-100 p-4">
            <p className="mb-3 text-xs font-semibold text-slate-500">Rent collected, last 7 months</p>
            <div className="flex h-28 items-end gap-2">
              {bars.map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-300"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -left-6 bottom-10 hidden w-60 animate-floaty rounded-2xl border border-slate-200 bg-white p-4 shadow-lift sm:block sm:-left-12">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-violet-600">
            <Wallet className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-900">Payment submitted</p>
            <p className="text-[11px] text-slate-500">Unit 4B · awaiting your review</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <span className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-center text-[11px] font-bold text-white">Verify</span>
          <span className="flex-1 rounded-lg border border-slate-200 py-1.5 text-center text-[11px] font-bold text-slate-600">
            Reject
          </span>
        </div>
      </div>
      <div className="absolute -right-3 -top-6 hidden w-56 animate-floaty rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lift [animation-delay:1.5s] sm:block sm:-right-8">
        <div className="mb-2 flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
            AL
          </span>
          <p className="text-xs font-semibold text-slate-900">Alex · Tenant</p>
        </div>
        <p className="rounded-xl rounded-tl-sm bg-slate-100 px-3 py-2 text-xs text-slate-700">
          The kitchen tap is leaking. Photo attached.
        </p>
        <p className="mt-1.5 text-right text-[10px] text-emerald-600">✓✓ Read</p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-white to-white">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-brand-200/40 via-sky-200/30 to-emerald-200/40 blur-3xl" />
      <div className="section relative grid items-center gap-14 pb-20 pt-10 lg:grid-cols-2 lg:pb-28 lg:pt-16">
        <div className="animate-fadeUp">
          {/* <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-700 shadow-card ring-1 ring-brand-100">
            <Sparkles className="h-4 w-4" aria-hidden /> Free, open-source property management
          </span> */}
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] sm:text-5xl lg:text-6xl">
            Rent, simplified for <span className="gradient-text">owners and tenants.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            Invoices, verified rent payments, maintenance requests and real-time chat, all in one clean place. Less chasing, fewer
            disputes, a clear record for everyone.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button as={Link} to="/register?role=tenant" size="lg" icon={HomeIcon}>
              I'm a tenant
            </Button>
            <Button as={Link} to="/register?role=owner" size="lg" variant="secondary" icon={Building2}>
              I'm a property owner
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            {['No credit card', 'Payments verified by owners', 'Works on every device'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- value strip */
function Strip() {
  const items = [
    [ShieldCheck, 'Verified payments', 'Owners confirm every payment'],
    [Zap, 'Live updates', 'Chat and alerts in real time'],
    [FileText, 'PDF & Excel', 'Receipts and exports on demand'],
    [Lock, 'Private by design', 'Everyone sees only their own data'],
  ];
  return (
    <section aria-label="Highlights" className="border-y border-slate-200 bg-white">
      <div className="section grid grid-cols-2 gap-6 py-8 lg:grid-cols-4">
        {items.map(([Icon, t, d]) => (
          <div key={t} className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="font-semibold text-slate-900">{t}</p>
              <p className="text-sm text-slate-500">{d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- features */
const FEATURES = [
  [
    Building2,
    'Property management',
    'List every property with photos, rent, amenities and occupancy. Archive instead of delete so history is never lost.',
    'brand',
  ],
  [
    Users,
    'Tenant management',
    'Add tenants by email, keep a full tenancy history and see every payment per tenant at a glance.',
    'sky',
  ],
  [
    Receipt,
    'Smart invoicing',
    'Create invoices in seconds or switch on automatic monthly billing with your own billing day and due date rules.',
    'violet',
  ],
  [
    ClipboardCheck,
    'Verified payments',
    'Tenants submit proof, owners verify or reject with a reason. Receipts are issued automatically as PDFs.',
    'emerald',
  ],
  [
    Wrench,
    'Maintenance workflow',
    'Tenants report issues with photos. Owners schedule, assign and resolve with a clear timeline for both sides.',
    'amber',
  ],
  [
    MessageCircle,
    'Real-time chat',
    'Message your landlord or tenant instantly, with typing indicators, read receipts and attachments.',
    'rose',
  ],
  [
    Bell,
    'Instant notifications',
    'Due dates, delay requests, status changes and new messages reach you live, and stay in your history.',
    'brand',
  ],
  [
    BarChart3,
    'Dashboards & reports',
    'Live income, outstanding rent, occupancy and maintenance stats. Export CSV, Excel or PDF in one click.',
    'sky',
  ],
  [
    CalendarClock,
    'Delay requests',
    'Life happens. Tenants can request more time and owners approve or decline with a new due date.',
    'violet',
  ],
];
const TONE = {
  brand: 'bg-brand-50 text-brand-600',
  sky: 'bg-sky-50 text-sky-600',
  violet: 'bg-violet-50 text-violet-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
};

function SectionHead({ eyebrow, title, text, center = true }) {
  return (
    <div className={cn('max-w-2xl', center && 'mx-auto text-center')}>
      <p className="text-sm font-bold uppercase tracking-wider text-brand-600">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-lg text-slate-600">{text}</p>}
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-slate-50 py-20 sm:py-28">
      <div className="section">
        <SectionHead
          eyebrow="Features"
          title="Everything you need to run rentals, nothing you don't"
          text="Built around how renting really works, so owners stay organised and tenants always know where they stand."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, t, d, tone]) => (
            <article
              key={t}
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift"
            >
              <span className={cn('mb-5 grid h-12 w-12 place-items-center rounded-2xl', TONE[tone])}>
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <h3 className="text-lg font-bold">{t}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- roles tabs */
const ROLE_CONTENT = {
  owner: {
    label: 'For property owners',
    icon: Building2,
    cta: ['/register?role=owner', 'Request an owner account'],
    title: 'Run your rentals with confidence',
    points: [
      'See collected, outstanding and overdue rent on one dashboard',
      'Create invoices or let RentConnect generate them every month',
      'Verify or reject payment claims, receipts are issued for you',
      'Review delay requests and set a new due date in one click',
      'Schedule, assign and resolve repairs with a visible timeline',
      'Export income and occupancy reports to Excel, CSV or PDF',
    ],
    card: [
      ['Rent collected this month', '$8,400', 'text-emerald-600'],
      ['Awaiting verification', '3 payments', 'text-violet-600'],
      ['Open repair requests', '2', 'text-amber-600'],
      ['Overdue invoices', '1', 'text-rose-600'],
    ],
  },
  tenant: {
    label: 'For tenants',
    icon: HomeIcon,
    cta: ['/register?role=tenant', 'Create a tenant account'],
    title: 'Know exactly what you owe, and when',
    points: [
      'One clear list of invoices with due dates and statuses',
      'Submit a payment with a reference or proof of payment',
      'Download invoices and receipts as PDFs whenever you need',
      'Ask for more time on rent with a single request',
      'Report maintenance issues with photos and follow progress',
      'Message your landlord directly and get instant replies',
    ],
    card: [
      ['Next rent due', '1 Jul · $950', 'text-brand-600'],
      ['Payment status', 'Verified ✓', 'text-emerald-600'],
      ['Repair request', 'Scheduled', 'text-violet-600'],
      ['Unread messages', '1', 'text-amber-600'],
    ],
  },
};
function Roles() {
  const [tab, setTab] = useState('owner');
  const c = ROLE_CONTENT[tab];
  return (
    <section id="roles" className="scroll-mt-20 py-20 sm:py-28">
      <div className="section">
        <SectionHead eyebrow="Two sides, one platform" title="Made for both sides of the lease" />
        <div role="tablist" aria-label="Audience" className="mx-auto mt-10 flex w-fit gap-1 rounded-2xl bg-slate-100 p-1.5">
          {Object.entries(ROLE_CONTENT).map(([k, v]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:px-6',
                tab === k ? 'bg-white text-brand-700 shadow-card' : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <v.icon className="h-4 w-4" aria-hidden /> {v.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" key={tab} className="mt-12 grid animate-fadeUp items-center gap-12 lg:grid-cols-2">
          <div>
            <h3 className="text-2xl font-extrabold sm:text-3xl">{c.title}</h3>
            <ul className="mt-6 space-y-3.5">
              {c.points.map((p) => (
                <li key={p} className="flex gap-3 text-slate-700">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Button as={Link} to={c.cta[0]} size="lg" className="mt-8" icon={ArrowRight}>
              {c.cta[1]}
            </Button>
          </div>
          <div className="rounded-3xl bg-gradient-to-br from-brand-50 to-emerald-50 p-6 sm:p-10" aria-hidden>
            <div className="grid grid-cols-2 gap-4">
              {c.card.map(([l, v, col]) => (
                <div key={l} className="rounded-2xl bg-white p-5 shadow-card">
                  <p className="text-xs font-medium text-slate-500">{l}</p>
                  <p className={cn('mt-2 text-xl font-extrabold', col)}>{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- how it works */
function How() {
  const steps = [
    [
      Building2,
      'Add your property',
      'Owners list a property and add tenants by email. Tenants just sign up and they are linked in seconds.',
    ],
    [
      Receipt,
      'Invoices go out',
      'Create an invoice or turn on automatic monthly billing. Tenants are notified instantly and reminded before the due date.',
    ],
    [
      Upload,
      'Tenant submits payment',
      'The tenant pays however they like and submits a reference or proof. The invoice moves to "awaiting verification".',
    ],
    [
      CheckCircle2,
      'Owner verifies, receipt issued',
      'One click to verify. The invoice is marked paid and a PDF receipt is generated for both sides.',
    ],
  ];
  return (
    <section id="how" className="scroll-mt-20 bg-gradient-to-b from-brand-50/70 to-white py-20 sm:py-28">
      <div className="section">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">How it works</p>
          <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">From first invoice to final receipt in four steps</h2>
        </div>
        <ol className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {steps.map(([Icon, t, d], i) => (
            <li key={t} className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <span className="absolute -top-4 left-6 grid h-8 w-8 place-items-center rounded-full bg-brand-500 text-sm font-bold ring-4 ring-slate-900">
                {i + 1}
              </span>
              <span className="mb-4 mt-2 grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-brand-200">
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <h3 className="text-lg font-bold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------- payment & maintenance spotlight */
function Spotlight() {
  const flow = [
    ['Tenant submits', 'Reference + proof', Upload, 'bg-violet-100 text-violet-700'],
    ['Awaiting verification', 'Invoice is locked', ScrollText, 'bg-amber-100 text-amber-700'],
    ['Owner verifies', 'Or rejects with a reason', ShieldCheck, 'bg-sky-100 text-sky-700'],
    ['Paid + receipt', 'PDF for both sides', CheckCircle2, 'bg-emerald-100 text-emerald-700'],
  ];
  return (
    <section className="py-20 sm:py-28">
      <div className="section grid items-center gap-14 lg:grid-cols-2">
        <div>
          <SectionHead
            center={false}
            eyebrow="Trust built in"
            title="Rent is only 'paid' when the owner says so"
            text="Tenants can never mark their own rent as paid. They submit a claim; the owner verifies it. That single rule removes the arguments, and leaves a clean audit trail."
          />
          <ul className="mt-6 space-y-3 text-slate-700">
            {[
              'Proof uploads are private to the two parties',
              'Rejected claims show the reason and can be resubmitted',
              'Every action is time-stamped and auditable',
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <Check className="mt-1 h-5 w-5 shrink-0 text-emerald-500" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <ol className="space-y-3" aria-label="Payment verification steps">
          {flow.map(([t, d, Icon, c], i) => (
            <li key={t} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-xl', c)}>
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <div className="flex-1">
                <p className="font-bold text-slate-900">{t}</p>
                <p className="text-sm text-slate-500">{d}</p>
              </div>
              <span className="text-sm font-bold text-slate-300">0{i + 1}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="section mt-20 grid gap-6 md:grid-cols-2">
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-7 shadow-card">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
            <Wrench className="h-6 w-6" aria-hidden />
          </span>
          <h3 className="mt-4 text-xl font-extrabold">Maintenance without the phone tag</h3>
          <p className="mt-2 text-slate-600">
            Report a problem with photos and urgency. Owners review, schedule and assign. Everyone sees a live timeline.
          </p>
          <div className="mt-6 flex items-center gap-2 overflow-x-auto text-xs font-semibold" aria-hidden>
            {['Pending', 'Reviewed', 'Scheduled', 'In progress', 'Completed'].map((s, i, a) => (
              <span key={s} className="flex items-center gap-2">
                <span
                  className={cn(
                    'whitespace-nowrap rounded-full px-3 py-1.5',
                    i === 3 ? 'bg-brand-600 text-white' : i < 3 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  )}
                >
                  {s}
                </span>
                {i < a.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-300" />}
              </span>
            ))}
          </div>
        </div>
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-7 shadow-card">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <MessageCircle className="h-6 w-6" aria-hidden />
          </span>
          <h3 className="mt-4 text-xl font-extrabold">Chat that keeps context</h3>
          <p className="mt-2 text-slate-600">
            Messages, files and read receipts live next to the property they're about, in real time, with history you can scroll
            back to.
          </p>
          <div className="mt-6 space-y-2 text-sm" aria-hidden>
            <p className="w-fit max-w-[80%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-2 text-slate-700">
              Hi! Can someone look at the heater on Friday?
            </p>
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-white">
              Booked for Friday 10am ✓
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- security */
function Security() {
  const items = [
    [KeyRound, 'Hardened sign-in', 'Passwords are hashed, sessions rotate automatically and can be ended on every device.'],
    [Lock, 'Strict privacy', 'Owners see only their properties, tenants only their own data. Enforced on the server.'],
    [FileText, 'Private documents', 'Payment proofs and repair photos are visible only to the people involved.'],
    [ScrollText, 'Full audit trail', 'Sensitive actions are recorded so you always know who did what, and when.'],
  ];
  return (
    <section id="security" className="scroll-mt-20 bg-gradient-to-b from-white to-brand-50/60 py-20 sm:py-28">
      <div className="section">
        <SectionHead
          eyebrow="Security & privacy"
          title="Your data and your money records stay protected"
          text="Security isn't an add-on. It's how RentConnect is built from the first line."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([Icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="font-bold">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- faq */
const FAQ = [
  [
    'Is RentConnect really free?',
    'Yes. RentConnect is open source and runs on free tools. There are no subscription fees and nothing to pay to get started.',
  ],
  [
    'Can I pay rent through the app?',
    'RentConnect tracks and verifies payments; it does not move money. Tenants pay the owner however they normally do (bank transfer, UPI, cash…) and then submit the reference or proof, which the owner verifies.',
  ],
  [
    'How do I get an owner account?',
    'Choose "I\'m a property owner" on the sign-up page and send a short request. An administrator reviews it and gives you your sign-in details; you set your own password at first login.',
  ],
  [
    'Can a tenant mark rent as paid?',
    'No. Tenants submit a payment claim and the invoice shows "awaiting verification" until the owner confirms it. That protects both sides.',
  ],
  [
    'Who can see my documents and messages?',
    'Only the people involved. Payment proofs, repair photos and chat attachments are private to the owner and tenant concerned.',
  ],
  [
    'What happens when a tenant moves out?',
    'The owner ends the tenancy. Invoices, payments and repair history are kept for your records, and new messaging stops.',
  ],
];
function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 py-20 sm:py-28">
      <div className="section max-w-3xl">
        <SectionHead eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-12 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-card">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                {q}
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-3 leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="px-4 pb-20 sm:px-6 lg:px-8">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-900 px-6 py-16 text-center text-white sm:px-12">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
        <Star className="mx-auto h-8 w-8 text-amber-300" aria-hidden />
        <h2 className="relative mt-4 text-3xl font-extrabold text-white sm:text-4xl">Ready for calmer renting?</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-lg text-brand-100">
          Join as a tenant in under a minute, or request an owner account today.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button as={Link} to="/register?role=tenant" size="lg" className="!bg-white !text-brand-700 hover:!bg-brand-50">
            Create tenant account
          </Button>
          <Button
            as={Link}
            to="/register?role=owner"
            size="lg"
            className="!border !border-white/40 !bg-white/10 !text-white hover:!bg-white/20"
          >
            Request owner account
          </Button>
        </div>
        <p className="relative mt-5 text-sm text-brand-200">
          Already a member?{' '}
          <Link to="/login" className="font-semibold text-white underline">
            Sign in
          </Link>
        </p>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="section grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-slate-500">
            Property management for owners and tenants. Free, open source and built to be trusted.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold text-slate-900">Product</p>
          <ul className="space-y-2 text-sm text-slate-600">
            {NAV.slice(0, 4).map(([l, h]) => (
              <li key={h}>
                <a className="hover:text-brand-600" href={h}>
                  {l}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold text-slate-900">Get started</p>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>
              <Link className="hover:text-brand-600" to="/register?role=tenant">
                Tenant sign up
              </Link>
            </li>
            <li>
              <Link className="hover:text-brand-600" to="/register?role=owner">
                Owner request
              </Link>
            </li>
            <li>
              <Link className="hover:text-brand-600" to="/login">
                Log in
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold text-slate-900">Resources</p>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>
              <a className="hover:text-brand-600" href="#faq">
                FAQ
              </a>
            </li>
            <li>
              <a className="hover:text-brand-600" href="#security">
                Security
              </a>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Contact className="h-4 w-4" aria-hidden /> support@rentconnect.example
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 py-6 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} RentConnect. All rights reserved.
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="bg-white">
      <Navbar />
      <main>
        <Hero />
        <Strip />
        <Features />
        <Roles />
        <How />
        <Spotlight />
        <Security />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}
