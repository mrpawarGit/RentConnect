import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Inbox,
  Loader2,
  Paperclip,
  Search,
  X,
  FileText,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { initials } from '../../lib/format';
import { normalizeApiError } from '../../api/errors';
import { useAuthedObjectUrl } from '../../hooks/useAuthedObjectUrl';

/* ---------- brand ---------- */
export function Logo({ className = '', light = false, size = 'md' }) {
  const box = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 font-bold tracking-tight',
        light ? 'text-white' : 'text-slate-900',
        size === 'lg' ? 'text-2xl' : 'text-xl',
        className
      )}
    >
      <span className={cn('grid place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lift', box)}>
        <svg viewBox="0 0 32 32" className="h-[60%] w-[60%]" fill="none" aria-hidden>
          <path d="M6 15.5 16 7l10 8.5V25a1 1 0 0 1-1 1h-5.5v-7h-7v7H7a1 1 0 0 1-1-1z" fill="#fff" />
        </svg>
      </span>
      RentConnect
    </span>
  );
}

/* ---------- buttons ---------- */
const BTN = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm shadow-brand-600/20 focus-visible:ring-brand-500',
  secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
};
const SIZE = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2.5 text-sm', lg: 'px-6 py-3 text-base' };

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, icon: Icon, className, children, as: As, disabled, ...rest },
  ref
) {
  const Comp = As || 'button';
  return (
    <Comp
      ref={ref}
      disabled={As ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-60',
        BTN[variant],
        SIZE[size],
        className
      )}
      {...(As ? rest : { type: rest.type || 'button', ...rest })}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : Icon ? (
        <Icon className="h-4 w-4" aria-hidden />
      ) : null}
      {children}
    </Comp>
  );
});

export const Spinner = ({ className }) => (
  <Loader2 className={cn('h-5 w-5 animate-spin text-brand-600', className)} aria-label="Loading" />
);
export const PageSpinner = () => (
  <div className="grid min-h-[40vh] place-items-center">
    <Spinner className="h-8 w-8" />
  </div>
);

/* ---------- form fields ---------- */
export function Field({ label, error, hint, required, children, className }) {
  const id = useId();
  const child =
    children && typeof children === 'object' && 'props' in children
      ? {
          ...children,
          props: {
            ...children.props,
            id,
            'aria-invalid': error ? true : undefined,
            'aria-describedby': error ? `${id}-err` : hint ? `${id}-hint` : undefined,
          },
        }
      : children;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}{' '}
          {required && (
            <span className="text-rose-500" aria-hidden>
              *
            </span>
          )}
        </label>
      )}
      {child}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
export const Input = forwardRef(function Input({ className, invalid, ...p }, ref) {
  return <input ref={ref} className={cn('input', (invalid || p['aria-invalid']) && 'input-error', className)} {...p} />;
});
export const Textarea = forwardRef(function Textarea({ className, rows = 4, ...p }, ref) {
  return (
    <textarea ref={ref} rows={rows} className={cn('input resize-y', p['aria-invalid'] && 'input-error', className)} {...p} />
  );
});
export const Select = forwardRef(function Select({ className, children, ...p }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'input appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27%3E%3Cpath stroke=%27%2394a3b8%27 stroke-width=%271.5%27 fill=%27none%27 d=%27m6 8 4 4 4-4%27/%3E%3C/svg%3E")] bg-[length:1.25rem] bg-[right_0.6rem_center] bg-no-repeat pr-9',
        p['aria-invalid'] && 'input-error',
        className
      )}
      {...p}
    >
      {children}
    </select>
  );
});
export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="input pl-9"
      />
    </div>
  );
}
export function Toggle({ checked, onChange, label, id }) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative inline-flex h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-300')}
    >
      <span
        className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')}
      />
    </button>
  );
}

/* ---------- display ---------- */
const TONES = {
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  purple: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  brand: 'bg-brand-50 text-brand-700 ring-brand-600/20',
};
export const Badge = ({ tone = 'slate', children, className }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
      TONES[tone],
      className
    )}
  >
    {children}
  </span>
);
export function StatusBadge({ map, value }) {
  const [label, tone] = map[value] || [value ?? '—', 'slate'];
  return <Badge tone={tone}>{label}</Badge>;
}
export const Card = ({ className, children, ...p }) => (
  <div className={cn('card', className)} {...p}>
    {children}
  </div>
);
export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link
            to={back.to}
            className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
const STAT_TONE = {
  brand: 'bg-brand-50 text-brand-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-rose-600',
  purple: 'bg-violet-50 text-violet-600',
  blue: 'bg-sky-50 text-sky-600',
};
export function StatCard({ icon: Icon, label, value, hint, tone = 'brand', to }) {
  const body = (
    <div className={cn('card flex items-start gap-4 p-5 transition', to && 'hover:-translate-y-0.5 hover:shadow-lift')}>
      {Icon && (
        <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', STAT_TONE[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 truncate text-2xl font-bold text-slate-900">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
  return to ? (
    <Link to={to} className="block rounded-2xl">
      {body}
    </Link>
  ) : (
    body
  );
}
export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-7 w-7" aria-hidden />
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function ErrorState({ error, onRetry }) {
  const e = normalizeApiError(error);
  const notFound = e.status === 404;
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-500">
        <AlertTriangle className="h-7 w-7" aria-hidden />
      </span>
      <h3 className="text-base font-semibold text-slate-900">
        {notFound ? 'Not found' : e.status === 403 ? 'No access' : 'Something went wrong'}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        {notFound ? "This item doesn't exist or isn't available to you." : e.message}
      </p>
      {onRetry && !notFound && (
        <Button variant="secondary" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export const Skeleton = ({ className }) => <div className={cn('animate-pulse rounded-lg bg-slate-200/70', className)} />;
export function Alert({ tone = 'info', title, children, className }) {
  const t = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    warn: 'border-amber-200 bg-amber-50 text-amber-900',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    purple: 'border-violet-200 bg-violet-50 text-violet-900',
  }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={cn('rounded-xl border px-4 py-3 text-sm', t, className)}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>
    </div>
  );
}
export function Avatar({ name, src, size = 'md', className }) {
  const s = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg' }[size];
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-brand-200 font-semibold text-brand-700',
        s,
        className
      )}
      aria-hidden
    >
      {src ? <img src={src} alt="" className="h-full w-full rounded-full object-cover" /> : initials(name)}
    </span>
  );
}
export const Dl = ({ items }) => (
  <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
    {items.filter(Boolean).map(([k, v]) => (
      <div key={k}>
        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</dt>
        <dd className="mt-1 break-words text-sm font-medium text-slate-900">{v ?? '—'}</dd>
      </div>
    ))}
  </dl>
);

/* ---------- modal ---------- */
export function Modal({ open, onClose, title, description, children, size = 'md', footer }) {
  const ref = useRef(null);
  const last = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    last.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(
      () => ref.current?.querySelector('[data-autofocus],input,select,textarea,button:not([data-close])')?.focus(),
      30
    );
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = [
          ...ref.current.querySelectorAll(
            'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'
          ),
        ];
        if (!f.length) return;
        const first = f[0];
        const lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      last.current?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className={cn(
          'relative flex max-h-[92vh] w-full animate-fadeUp flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl',
          w
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          <button
            data-close
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:rounded-b-3xl">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', tone = 'danger', loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-slate-600">{children}</div>
    </Modal>
  );
}

/* ---------- table / pagination / tabs ---------- */
export function DataTable({ columns, rows, onRowClick, rowKey = (r) => r._id, caption }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('whitespace-nowrap px-5 py-3 font-semibold', c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(r) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={cn('transition', onRowClick && 'cursor-pointer hover:bg-brand-50/40 focus-visible:bg-brand-50/60')}
            >
              {columns.map((c) => (
                <td key={c.key} className={cn('px-5 py-3.5 align-middle text-slate-700', c.className)}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1)
    return meta ? (
      <p className="px-5 py-3 text-xs text-slate-500">
        {meta.total} result{meta.total === 1 ? '' : 's'}
      </p>
    ) : null;
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"
    >
      <p className="text-xs text-slate-500">
        Page {meta.page} of {meta.totalPages} · {meta.total} results
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
          Prev
        </Button>
        <Button size="sm" variant="secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
          Next <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            'whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
            value === t.value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-200/70 px-1.5 text-xs">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- dropdown ---------- */
export function Dropdown({ trigger, children, align = 'right', label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => (!ref.current?.contains(e.target) || e.type === 'keydown') && setOpen(false);
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className="rounded-xl"
      >
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className={cn(
            'absolute z-40 mt-2 min-w-[12rem] animate-fadeUp rounded-xl border border-slate-200 bg-white p-1.5 shadow-lift',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
export const MenuItem = ({ icon: Icon, children, danger, as: As = 'button', ...p }) => (
  <As
    role="menuitem"
    className={cn(
      'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium',
      danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-100'
    )}
    {...p}
  >
    {Icon && <Icon className="h-4 w-4" aria-hidden />}
    {children}
  </As>
);

/* ---------- files ---------- */
export function FileDrop({ files, onChange, accept, max = 5, label = 'Add photos', hint, errors = [], allowPdf = false }) {
  const inputRef = useRef(null);
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null));
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);
  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500 transition hover:border-brand-400 hover:bg-brand-50/40"
      >
        <ImagePlus className="h-6 w-6 text-brand-500" aria-hidden />
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="text-xs">
          {hint || `${allowPdf ? 'JPG, PNG, WebP or PDF' : 'JPG, PNG or WebP'} · up to 5 MB each · max ${max}`}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple={max > 1}
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onChange([...e.target.files]);
          e.target.value = '';
        }}
        aria-label={label}
      />
      {errors.length > 0 && (
        <ul role="alert" className="mt-2 space-y-0.5 text-xs font-medium text-rose-600">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white">
              {previews[i] ? (
                <img src={previews[i]} alt={f.name} className="h-24 w-full object-cover" />
              ) : (
                <div className="grid h-24 place-items-center text-slate-400">
                  <FileText className="h-8 w-8" />
                </div>
              )}
              <p className="truncate px-2 py-1 text-xs text-slate-600">{f.name}</p>
              <button
                type="button"
                onClick={() =>
                  onChange(
                    files.filter((_, j) => j !== i),
                    true
                  )
                }
                className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-slate-600 shadow hover:text-rose-600"
                aria-label={`Remove ${f.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Image / PDF behind the Authorization header (private files). */
export function AuthedImage({ url, alt = '', className, onClick }) {
  const { src, loading, error } = useAuthedObjectUrl(url);
  if (loading) return <Skeleton className={cn('h-24 w-24', className)} />;
  if (error || !src)
    return (
      <div className={cn('grid place-items-center rounded-lg bg-slate-100 text-xs text-slate-400', className)}>Unavailable</div>
    );
  return <img src={src} alt={alt} onClick={onClick} className={cn(onClick && 'cursor-zoom-in', className)} />;
}
export function Gallery({ urls = [], alt = 'Attachment' }) {
  const [open, setOpen] = useState(null);
  if (!urls.length) return null;
  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {urls.map((u, i) => (
          <li key={u}>
            <button
              type="button"
              onClick={() => setOpen(u)}
              className="block w-full overflow-hidden rounded-xl border border-slate-200"
              aria-label={`Open ${alt} ${i + 1}`}
            >
              <AuthedImage url={u} alt={`${alt} ${i + 1}`} className="h-24 w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title={alt} size="xl">
        {open && <AuthedImage url={open} alt={alt} className="mx-auto max-h-[70vh] rounded-lg" />}
      </Modal>
    </>
  );
}
export { Paperclip };
