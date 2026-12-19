import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError } from '../../api/errors';
import { PasswordInput, PasswordRules, applyFieldErrors, passwordRule } from '../../components/forms';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  Dl,
  Field,
  Input,
  PageHeader,
  Textarea,
} from '../../components/ui';
import { ROLES } from '../../lib/constants';
import { dateTime, dateShort } from '../../lib/format';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  phone: z.string().trim().max(30).optional(),
  contactInfo: z.string().max(500).optional(),
});
const pwSchema = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: passwordRule, confirm: z.string() })
  .refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

function ProfileForm() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, phone: user.phone || '', contactInfo: '' },
  });
  const m = useMutation({
    mutationFn: (v) => api.patch('/users/me', v),
    onSuccess: (r) => {
      updateUser(r.data.data);
      reset({ name: r.data.data.name, phone: r.data.data.phone || '', contactInfo: '' });
      toast.success('Profile updated');
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) toast.error(n.message);
    },
  });
  return (
    <Card>
      <CardHeader title="Personal details" subtitle="Your landlord or tenants see this contact information." />
      <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-5 p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name?.message}>
            <Input {...register('name')} />
          </Field>
          <Field label="Phone" error={errors.phone?.message}>
            <Input type="tel" {...register('phone')} />
          </Field>
        </div>
        <Field label="Email" hint="Your email is your sign-in and can't be changed here.">
          <Input value={user.email} disabled readOnly />
        </Field>
        <Field label="Additional contact info" error={errors.contactInfo?.message}>
          <Textarea rows={2} placeholder="Optional, e.g. best time to call" {...register('contactInfo')} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={m.isPending} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(pwSchema) });
  const m = useMutation({
    mutationFn: (v) => changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: () => {
      toast.success('Password changed. Other devices were signed out.');
      reset();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors, ['currentPassword', 'newPassword']))
        setError('currentPassword', { message: n.message });
    },
  });
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-5 p-5">
      <Field label="Current password" error={errors.currentPassword?.message}>
        <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
      </Field>
      <Field label="New password" error={errors.newPassword?.message}>
        <PasswordInput autoComplete="new-password" {...register('newPassword')} />
      </Field>
      <PasswordRules value={watch('newPassword')} />
      <Field label="Confirm new password" error={errors.confirm?.message}>
        <PasswordInput autoComplete="new-password" {...register('confirm')} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={m.isPending}>
          Update password
        </Button>
      </div>
    </form>
  );
}

export default function Profile() {
  const { user, logoutAll } = useAuth();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (window.location.hash === '#security') document.getElementById('security')?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  const all = async () => {
    setBusy(true);
    try {
      await logoutAll();
    } catch (e) {
      toast.error(normalizeApiError(e).message);
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <>
      <PageHeader title="My profile" subtitle="Manage your details and account security." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit p-6">
          <div className="flex items-center gap-4">
            <Avatar name={user.name} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-slate-900">{user.name}</p>
              <Badge tone="brand">{ROLES[user.role]}</Badge>
            </div>
          </div>
          <div className="mt-6">
            <Dl
              items={[
                ['Email', user.email],
                ['Account status', user.status],
                ['Member since', dateShort(user.createdAt)],
                ['Last sign-in', dateTime(user.lastLoginAt)],
              ]}
            />
          </div>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <ProfileForm />
          <Card id="security">
            <CardHeader title="Password & security" />
            <PasswordForm />
            <div className="border-t border-slate-100 p-5">
              <Alert tone="info" title="Signed in on other devices?">
                Sign out everywhere to end every active session, including this one.
              </Alert>
              <Button variant="secondary" icon={LogOut} className="mt-4" onClick={() => setConfirm(true)}>
                Sign out of all devices
              </Button>
            </div>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Sign out everywhere?"
        confirmLabel="Sign out of all devices"
        tone="primary"
        loading={busy}
        onConfirm={all}
      >
        All sessions, including this one, will end and you'll need to sign in again.
      </ConfirmDialog>
    </>
  );
}
