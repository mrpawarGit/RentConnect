import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound } from 'lucide-react';
import { Alert, Button, Field, Logo } from '../../components/ui';
import { PasswordInput, PasswordRules, applyFieldErrors, passwordRule } from '../../components/forms';
import { useAuth } from '../../context/AuthContext';
import { normalizeApiError } from '../../api/errors';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current (temporary) password'),
    newPassword: passwordRule,
    confirm: z.string(),
  })
  .refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the temporary one',
  });

/** Forced step: seeded admin and admin-created accounts must replace their temporary password before using the app. */
export default function ForcePassword() {
  const { user, changePassword, logout } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState(null);
  const {
    register,
    handleSubmit,
    watch,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  const onSubmit = async (v) => {
    setError(null);
    try {
      await changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword });
      nav('/app', { replace: true });
    } catch (e) {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setFieldError, n.fieldErrors, ['currentPassword', 'newPassword'])) setError(n.message);
    }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-brand-50 via-white to-emerald-50 p-5">
      <div className="card w-full max-w-md p-8 shadow-lift">
        <Logo className="mb-6" />
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <KeyRound className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="text-2xl font-extrabold">Set a new password</h1>
        <p className="mt-1 text-sm text-slate-500">
          Hi {user?.name?.split(' ')[0]}, for your security you need to replace your temporary password before continuing.
        </p>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Temporary password" error={errors.currentPassword?.message}>
            <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
          </Field>
          <Field label="New password" error={errors.newPassword?.message}>
            <PasswordInput autoComplete="new-password" {...register('newPassword')} />
          </Field>
          <PasswordRules value={watch('newPassword')} />
          <Field label="Confirm new password" error={errors.confirm?.message}>
            <PasswordInput autoComplete="new-password" {...register('confirm')} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Save and continue
          </Button>
        </form>
        <button onClick={logout} className="mt-5 w-full text-center text-sm font-medium text-slate-500 hover:text-slate-800">
          Sign out
        </button>
      </div>
    </div>
  );
}
