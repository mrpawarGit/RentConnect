import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Building2, CheckCircle2, ClipboardCheck, User } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { Alert, Button, Field, Input, Textarea } from '../../components/ui';
import { PasswordInput, PasswordRules, applyFieldErrors, passwordRule } from '../../components/forms';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { normalizeApiError } from '../../api/errors';
import { clean, cn } from '../../lib/utils';

const base = {
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.string().trim().min(1, 'Enter your email').email('Enter a valid email'),
  phone: z.string().trim().max(30).optional(),
};
const tenantSchema = z
  .object({
    ...base,
    password: passwordRule,
    confirm: z.string(),
    terms: z.literal(true, { message: 'Please accept the terms to continue' }),
  })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });
const ownerSchema = z.object({
  ...base,
  propertyCount: z.union([z.literal(''), z.coerce.number().int().min(0).max(100000)]).optional(),
  message: z.string().trim().max(1000).optional(),
});

const ROLES = [
  { key: 'tenant', label: "I'm a tenant", icon: User, text: 'Create your account instantly to pay rent and request repairs.' },
  {
    key: 'owner',
    label: "I'm a property owner",
    icon: Building2,
    text: 'Request an owner account. An administrator approves it.',
  },
];

function TenantForm() {
  const { registerTenant } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState(null);
  const {
    register,
    handleSubmit,
    watch,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(tenantSchema), defaultValues: { terms: false } });
  const onSubmit = async (v) => {
    setError(null);
    try {
      await registerTenant(clean({ name: v.name, email: v.email.toLowerCase(), phone: v.phone, password: v.password }));
      nav('/app', { replace: true });
    } catch (e) {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setFieldError, n.fieldErrors, ['name', 'email', 'phone', 'password']))
        setError(n.status === 409 ? 'An account with this email already exists. Try signing in.' : n.message);
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Full name" required error={errors.name?.message}>
        <Input autoComplete="name" {...register('name')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" required error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          <Input type="tel" autoComplete="tel" {...register('phone')} />
        </Field>
      </div>
      <Field label="Password" required error={errors.password?.message}>
        <PasswordInput autoComplete="new-password" {...register('password')} />
      </Field>
      <PasswordRules value={watch('password')} />
      <Field label="Confirm password" required error={errors.confirm?.message}>
        <PasswordInput autoComplete="new-password" {...register('confirm')} />
      </Field>
      <div>
        <label className="inline-flex cursor-pointer items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600" {...register('terms')} /> I
          agree to the Terms of Service and Privacy Policy.
        </label>
        {errors.terms && (
          <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
            {errors.terms.message}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        Create tenant account
      </Button>
    </form>
  );
}

function OwnerForm() {
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(ownerSchema) });
  const m = useMutation({
    mutationFn: (v) =>
      api.post(
        '/auth/owner-requests',
        clean({
          name: v.name,
          email: v.email.toLowerCase(),
          phone: v.phone,
          propertyCount: v.propertyCount === '' ? undefined : v.propertyCount,
          message: v.message,
        })
      ),
  });
  const onSubmit = (v) =>
    m.mutate(v, {
      onSuccess: () => setDone(true),
      onError: (e) => applyFieldErrors(setFieldError, normalizeApiError(e).fieldErrors),
    });
  if (done)
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-white text-emerald-600 shadow-card">
          <ClipboardCheck className="h-7 w-7" />
        </span>
        <h2 className="text-xl font-bold text-emerald-900">Request received</h2>
        <p className="mt-2 text-sm text-emerald-800">
          Thanks! An administrator will review your request and contact you with your sign-in details. You'll be asked to choose a
          new password the first time you sign in.
        </p>
        <Button as={Link} to="/login?role=owner" variant="secondary" className="mt-6">
          Go to owner sign in
        </Button>
      </div>
    );
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Alert tone="info" title="How owner accounts work">
        Owner accounts are approved by an administrator to keep tenants and money safe. Tell us a little about you and we'll get
        back to you.
      </Alert>
      {m.isError && !Object.keys(normalizeApiError(m.error).fieldErrors).length && (
        <Alert tone="error">{normalizeApiError(m.error).message}</Alert>
      )}
      <Field label="Full name" required error={errors.name?.message}>
        <Input autoComplete="name" {...register('name')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" required error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          <Input type="tel" autoComplete="tel" {...register('phone')} />
        </Field>
      </div>
      <Field label="How many properties do you manage?" error={errors.propertyCount?.message}>
        <Input type="number" min="0" inputMode="numeric" {...register('propertyCount')} />
      </Field>
      <Field label="Anything we should know?" error={errors.message?.message}>
        <Textarea rows={3} placeholder="Optional" {...register('message')} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
        Request owner account
      </Button>
    </form>
  );
}

export default function Register() {
  const [sp, setSp] = useSearchParams();
  const role = sp.get('role') === 'owner' ? 'owner' : 'tenant';
  return (
    <AuthLayout
      wide
      title="Create your account"
      subtitle="Tell us how you'll use RentConnect."
      footer={
        <>
          Already have an account?{' '}
          <Link to={`/login?role=${role}`} className="font-semibold text-brand-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div role="radiogroup" aria-label="Account type" className="mb-8 grid gap-3 sm:grid-cols-2">
        {ROLES.map((r) => (
          <button
            key={r.key}
            type="button"
            role="radio"
            aria-checked={role === r.key}
            onClick={() => setSp({ role: r.key }, { replace: true })}
            className={cn(
              'relative rounded-2xl border-2 p-4 text-left transition',
              role === r.key ? 'border-brand-500 bg-brand-50/60 shadow-lift' : 'border-slate-200 bg-white hover:border-slate-300'
            )}
          >
            {role === r.key && <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-brand-600" aria-hidden />}
            <span
              className={cn(
                'mb-3 grid h-10 w-10 place-items-center rounded-xl',
                role === r.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
              )}
            >
              <r.icon className="h-5 w-5" aria-hidden />
            </span>
            <p className="font-semibold text-slate-900">{r.label}</p>
            <p className="mt-0.5 text-sm text-slate-500">{r.text}</p>
          </button>
        ))}
      </div>
      {role === 'tenant' ? <TenantForm /> : <OwnerForm />}
    </AuthLayout>
  );
}
