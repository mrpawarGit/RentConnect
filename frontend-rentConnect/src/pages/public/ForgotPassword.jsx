import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import { Alert, Button, Field, Input } from '../../components/ui';
import { api } from '../../api/client';
import { normalizeApiError } from '../../api/errors';

const schema = z.object({ email: z.string().trim().min(1, 'Enter your email').email('Enter a valid email') });

/** Development only: the backend has no email provider, so reset links are readable here. Removed from production builds. */
function DevMailbox() {
  const q = useQuery({
    queryKey: ['dev-mailbox'],
    queryFn: async () => (await api.get('/dev/mailbox')).data.data,
    refetchOnWindowFocus: false,
  });
  return (
    <details className="mt-6 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <summary className="cursor-pointer font-semibold">Developer: reset links (dev mode only)</summary>
      <ul className="mt-3 space-y-2">
        {(q.data || []).map((m) => (
          <li key={m.at} className="break-all">
            <span className="text-xs opacity-70">{m.to}</span>
            <br />
            <a className="font-medium underline" href={m.link.replace(/^https?:\/\/[^/]+/, '')}>
              {m.link}
            </a>
          </li>
        ))}
        {q.data?.length === 0 && (
          <li>
            No emails yet. Request a reset first, then{' '}
            <button className="underline" onClick={() => q.refetch()}>
              refresh
            </button>
            .
          </li>
        )}
      </ul>
      <button className="mt-2 text-xs underline" onClick={() => q.refetch()}>
        Refresh
      </button>
    </details>
  );
}

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const m = useMutation({
    mutationFn: (v) => api.post('/auth/forgot-password', { email: v.email.toLowerCase() }),
    onSuccess: () => setSent(true),
  });
  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link."
      footer={
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <MailCheck className="mx-auto mb-3 h-10 w-10 text-emerald-600" aria-hidden />
          <p className="font-semibold text-emerald-900">Check your inbox</p>
          <p className="mt-1 text-sm text-emerald-800">
            If an account exists for that email, a password reset link is on its way. The link expires in 30 minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-5">
          {m.isError && <Alert tone="error">{normalizeApiError(m.error).message}</Alert>}
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...register('email')} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Send reset link
          </Button>
        </form>
      )}
      {import.meta.env.DEV && <DevMailbox />}
    </AuthLayout>
  );
}
