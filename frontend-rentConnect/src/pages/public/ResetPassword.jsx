import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import AuthLayout from '../../components/layout/AuthLayout';
import { Alert, Button, Field } from '../../components/ui';
import { PasswordInput, PasswordRules, passwordRule } from '../../components/forms';
import { api } from '../../api/client';
import { normalizeApiError } from '../../api/errors';

const schema = z
  .object({ newPassword: passwordRule, confirm: z.string() })
  .refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export default function ResetPassword() {
  const nav = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') || '');
  useEffect(() => {
    // the token must not stay in the address bar, history or referrers
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const m = useMutation({
    mutationFn: (v) => api.post('/auth/reset-password', { token, newPassword: v.newPassword }),
    onSuccess: () => nav('/login?reset=1', { replace: true }),
  });
  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Pick something you haven't used before."
      footer={
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {!token ? (
        <Alert tone="error" title="This reset link is incomplete">
          Open the link from your email again, or{' '}
          <Link className="font-semibold underline" to="/forgot-password">
            request a new one
          </Link>
          .
        </Alert>
      ) : (
        <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-5">
          {m.isError && (
            <Alert tone="error">
              {normalizeApiError(m.error).status === 400
                ? 'This link is invalid or has expired. Please request a new one.'
                : normalizeApiError(m.error).message}
            </Alert>
          )}
          <Field label="New password" error={errors.newPassword?.message}>
            <PasswordInput autoComplete="new-password" {...register('newPassword')} />
          </Field>
          <PasswordRules value={watch('newPassword')} />
          <Field label="Confirm new password" error={errors.confirm?.message}>
            <PasswordInput autoComplete="new-password" {...register('confirm')} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
