import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Edit3, Repeat, ShieldOff } from 'lucide-react';
import { api } from '../../api/client';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, normalizeApiError } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  Dl,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageSpinner,
  Select,
  StatusBadge,
} from '../../components/ui';
import { ROLES, USER_STATUS } from '../../lib/constants';
import { dateTime, timeAgo, titleCase } from '../../lib/format';

function EditModal({ open, onClose, user }) {
  const qc = useQueryClient();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      z.object({
        name: z.string().trim().min(2).max(100),
        email: z.string().trim().email('Enter a valid email'),
        phone: z.string().max(30).optional(),
      })
    ),
    defaultValues: { name: user.name, email: user.email, phone: user.phone || '' },
  });
  const m = useMutation({
    mutationFn: (v) => api.patch(`/admin/users/${user._id}`, { ...v, email: v.email.toLowerCase() }),
    onSuccess: () => {
      toast.success('User updated');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) setError('email', { message: n.message });
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit user"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="edit-user" type="submit" loading={m.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-user" onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
        <Field label="Name" error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" {...register('email')} />
        </Field>
        <Field label="Phone">
          <Input {...register('phone')} />
        </Field>
      </form>
    </Modal>
  );
}

export default function UserDetail() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [role, setRole] = useState('');
  const q = useResource('users', `/admin/users/${id}`);
  const inval = () => {
    qc.invalidateQueries({ queryKey: ['users'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const status = useMutation({
    mutationFn: (s) => api.patch(`/admin/users/${id}/status`, { status: s }),
    onSuccess: () => {
      toast.success('Status updated');
      setModal(null);
      inval();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setModal(null);
    },
  });
  const changeRole = useMutation({
    mutationFn: () => api.patch(`/admin/users/${id}/role`, { role }),
    onSuccess: () => {
      toast.success('Role changed. Their sessions were ended.');
      setModal(null);
      inval();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setModal(null);
    },
  });
  if (q.isLoading) return <PageSpinner />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const { user: u, counts, activity } = q.data;
  const self = u._id === me.id;
  const isAdmin = u.role === 'admin';
  return (
    <>
      <PageHeader
        back={{ to: '/app/users', label: 'All users' }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {u.name}
            <StatusBadge map={USER_STATUS} value={u.status} />
          </span>
        }
        subtitle={u.email}
        actions={
          <>
            <Button variant="secondary" icon={Edit3} onClick={() => setModal('edit')}>
              Edit
            </Button>
            {!isAdmin && (
              <Button
                variant="secondary"
                icon={Repeat}
                onClick={() => {
                  setRole(u.role === 'tenant' ? 'landlord' : 'tenant');
                  setModal('role');
                }}
              >
                Change role
              </Button>
            )}
            {u.status === 'active' ? (
              <>
                <Button variant="secondary" icon={Ban} disabled={self} onClick={() => setModal('suspended')}>
                  Suspend
                </Button>
                <Button
                  variant="ghost"
                  icon={ShieldOff}
                  disabled={self}
                  className="text-rose-600 hover:bg-rose-50"
                  onClick={() => setModal('inactive')}
                >
                  Deactivate
                </Button>
              </>
            ) : (
              <Button variant="success" icon={CheckCircle2} loading={status.isPending} onClick={() => status.mutate('active')}>
                {u.status === 'suspended' ? 'Restore account' : 'Activate'}
              </Button>
            )}
          </>
        }
      />
      {self && (
        <Alert tone="info" className="mb-5">
          This is your own account. You can't suspend, deactivate or change your own role.
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit p-6">
          <div className="flex items-center gap-4">
            <Avatar name={u.name} size="lg" />
            <div>
              <Badge tone={isAdmin ? 'purple' : u.role === 'landlord' ? 'brand' : 'blue'}>{ROLES[u.role]}</Badge>
            </div>
          </div>
          <div className="mt-6">
            <Dl
              items={[
                ['Phone', u.phone],
                ['Registered', dateTime(u.createdAt)],
                ['Last sign-in', u.lastLoginAt ? `${dateTime(u.lastLoginAt)} (${timeAgo(u.lastLoginAt)})` : 'Never'],
                ['Must change password', u.mustChangePassword ? 'Yes' : 'No'],
                u.role === 'landlord' && ['Properties owned', counts.properties],
                u.role === 'tenant' && ['Active tenancies', counts.activeTenancies],
              ]}
            />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recent activity" subtitle="Actions by and on this account." />
          {activity.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No activity recorded.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {activity.map((a) => (
                <li key={a._id} className="flex items-start justify-between gap-4 px-5 py-3.5 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{titleCase(a.action.replace('.', ' '))}</p>
                    <p className="text-xs text-slate-500">
                      {a.entityType}
                      {a.ipAddress ? ` · ${a.ipAddress}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">{timeAgo(a.createdAt)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
      {modal === 'edit' && <EditModal open onClose={() => setModal(null)} user={u} />}
      <ConfirmDialog
        open={modal === 'suspended' || modal === 'inactive'}
        onClose={() => setModal(null)}
        title={modal === 'suspended' ? 'Suspend this account?' : 'Deactivate this account?'}
        confirmLabel={modal === 'suspended' ? 'Suspend' : 'Deactivate'}
        loading={status.isPending}
        onConfirm={() => status.mutate(modal)}
      >
        {u.name} will be signed out everywhere immediately and won't be able to sign in until you restore the account.{' '}
        {isAdmin && 'The last active administrator can never be deactivated.'}
      </ConfirmDialog>
      <ConfirmDialog
        open={modal === 'role'}
        onClose={() => setModal(null)}
        title="Change role?"
        confirmLabel="Change role"
        tone="primary"
        loading={changeRole.isPending}
        onConfirm={() => changeRole.mutate()}
      >
        <Field label="New role">
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="tenant">Tenant</option>
            <option value="landlord">Property owner</option>
          </Select>
        </Field>
        <p className="mt-3">
          Their sessions end and they must sign in again. A landlord who still owns properties, or a tenant with an active
          tenancy, can't be changed.
        </p>
      </ConfirmDialog>
    </>
  );
}
