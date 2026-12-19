import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, ShieldCheck, User } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { Alert, Button, Field, Input } from '../../components/ui';
import { PasswordInput } from '../../components/forms';
import { useAuth } from '../../context/AuthContext';
import { normalizeApiError } from '../../api/errors';
import { cn } from '../../lib/utils';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email').email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().optional(),
});

export const PORTALS = [
  { key: 'tenant', role: 'tenant', label: 'Tenant', icon: User, blurb: 'Pay rent, request repairs and chat with your landlord.' },
  {
    key: 'owner',
    role: 'landlord',
    label: 'Property owner',
    icon: Building2,
    blurb: 'Manage properties, tenants, rent and maintenance.',
  },
  { key: 'admin', role: 'admin', label: 'Admin', icon: ShieldCheck, blurb: 'Platform administration.' },
];

export default function Login() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { login, notice } = useAuth();
  const initial = PORTALS.find((p) => p.key === sp.get('role')) || PORTALS[0];
  const [portal, setPortal] = useState(initial);
  const [error, setError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { remember: false } });

  const onSubmit = async (v) => {
    setError(null);
    try {
      const user = await login({
        email: v.email.toLowerCase(),
        password: v.password,
        remember: !!v.remember,
        expectedRole: portal.role,
      });
      const next = sp.get('next');
      nav(user.mustChangePassword ? '/change-password-required' : next && next.startsWith('/app') ? next : '/app', {
        replace: true,
      });
    } catch (e) {
      setError(e.roleMismatch ? e.message : normalizeApiError(e).message);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Choose how you use RentConnect, then sign in."
      footer={
        portal.key === 'admin' ? (
          <>
            Administrator accounts are provisioned by the system.{' '}
            <Link to="/login" onClick={() => setPortal(PORTALS[0])} className="font-semibold text-brand-600 hover:underline">
              Back to tenant & owner sign in
            </Link>
          </>
        ) : (
          <>
            New to RentConnect?{' '}
            <Link to={`/register?role=${portal.key}`} className="font-semibold text-brand-600 hover:underline">
              Create an account
            </Link>
          </>
        )
      }
    >
      <div role="radiogroup" aria-label="Sign in as" className="mb-6 grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1.5">
        {PORTALS.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={portal.key === p.key}
            onClick={() => {
              setPortal(p);
              setError(null);
            }}
            className={cn(
              'flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold transition sm:text-sm',
              portal.key === p.key ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <p.icon className="h-5 w-5" aria-hidden />
            {p.label}
          </button>
        ))}
      </div>
      <p className="-mt-2 mb-6 text-sm text-slate-500">{portal.blurb}</p>

      {notice && (
        <Alert tone="warn" className="mb-4">
          {notice}
        </Alert>
      )}
      {sp.get('reason') === 'expired' && !notice && (
        <Alert tone="warn" className="mb-4">
          Your session expired. Please sign in again.
        </Alert>
      )}
      {sp.get('reset') === '1' && (
        <Alert tone="success" className="mb-4">
          Password updated. Sign in with your new password.
        </Alert>
      )}
      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <PasswordInput autoComplete="current-password" placeholder="Your password" {...register('password')} />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              {...register('remember')}
            />{' '}
            Remember me
          </label>
          <Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Sign in as {portal.label.toLowerCase()}
        </Button>
      </form>
    </AuthLayout>
  );
}
