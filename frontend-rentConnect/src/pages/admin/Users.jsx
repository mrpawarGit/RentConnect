import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus, Users as UsersIcon } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError } from '../../api/errors';
import { PasswordInput, PasswordRules, applyFieldErrors, passwordRule } from '../../components/forms';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageSpinner,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
} from '../../components/ui';
import { ROLES, USER_STATUS } from '../../lib/constants';
import { dateShort, timeAgo } from '../../lib/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(100),
  email: z.string().trim().min(1, 'Enter an email').email('Enter a valid email'),
  role: z.enum(['landlord', 'tenant']),
  password: passwordRule,
  phone: z.string().max(30).optional(),
});

function CreateUser({ open, onClose }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [done, setDone] = useState(null);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { role: 'landlord' } });
  const m = useMutation({
    mutationFn: (v) => api.post('/admin/users', { ...v, email: v.email.toLowerCase(), phone: v.phone || undefined }),
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setDone({ email: r.data.data.email, password: v.password });
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) setError('email', { message: n.message });
    },
  });
  const close = () => {
    setDone(null);
    reset();
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={done ? 'Account created' : 'Create an account'}
      description={done ? undefined : 'The user must change this temporary password at first sign-in.'}
      footer={
        done ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button form="create-user" type="submit" loading={m.isPending} icon={Plus}>
              Create account
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="space-y-4">
          <Alert tone="success">
            Share these sign-in details securely with the user. They will be asked to choose a new password.
          </Alert>
          <div className="rounded-xl bg-slate-50 p-4 text-sm">
            <p>
              <span className="text-slate-500">Email:</span> <strong>{done.email}</strong>
            </p>
            <p className="mt-1">
              <span className="text-slate-500">Temporary password:</span> <code className="font-bold">{done.password}</code>
            </p>
          </div>
          <Button
            variant="secondary"
            icon={Copy}
            onClick={() =>
              navigator.clipboard
                ?.writeText(`Email: ${done.email}\nTemporary password: ${done.password}`)
                .then(() => toast.success('Copied'))
            }
          >
            Copy details
          </Button>
        </div>
      ) : (
        <form id="create-user" onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name?.message}>
              <Input {...register('name')} />
            </Field>
            <Field label="Role" required error={errors.role?.message}>
              <Select {...register('role')}>
                <option value="landlord">Property owner</option>
                <option value="tenant">Tenant</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" required error={errors.email?.message}>
              <Input type="email" {...register('email')} />
            </Field>
            <Field label="Phone" error={errors.phone?.message}>
              <Input type="tel" {...register('phone')} />
            </Field>
          </div>
          <Field label="Temporary password" required error={errors.password?.message}>
            <PasswordInput autoComplete="new-password" {...register('password')} />
          </Field>
          <PasswordRules value={watch('password')} />
        </form>
      )}
    </Modal>
  );
}

export default function Users() {
  const nav = useNavigate();
  const [create, setCreate] = useState(false);
  const [p, set] = useUrlState({ page: '1', q: '', role: '', status: '' });
  const [q, setQ] = useState(p.q);
  const dq = useDebounce(q);
  useEffect(() => {
    if (dq !== p.q) set({ q: dq });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useList('users', '/admin/users', { page: p.page, limit: 15, q: p.q, role: p.role, status: p.status });
  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone on the platform."
        actions={
          <Button icon={Plus} onClick={() => setCreate(true)}>
            Create account
          </Button>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <SearchInput value={q} onChange={setQ} placeholder="Search by name or email" />
        <Select aria-label="Role" value={p.role} onChange={(e) => set({ role: e.target.value })}>
          <option value="">All roles</option>
          {Object.entries(ROLES).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={p.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All statuses</option>
          {Object.entries(USER_STATUS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </div>
      <Card>
        {list.isLoading ? (
          <PageSpinner />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.data.items.length === 0 ? (
          <EmptyState icon={UsersIcon} title="No users found" text="Try different filters." />
        ) : (
          <>
            <DataTable
              caption="Users"
              rows={list.data.items}
              onRowClick={(r) => nav(`/app/users/${r._id}`)}
              columns={[
                {
                  key: 'n',
                  header: 'User',
                  render: (r) => (
                    <span className="flex items-center gap-3">
                      <Avatar name={r.name} size="sm" />
                      <span>
                        <span className="block font-semibold text-slate-900">{r.name}</span>
                        <span className="block text-xs text-slate-500">{r.email}</span>
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'r',
                  header: 'Role',
                  render: (r) => (
                    <Badge tone={r.role === 'admin' ? 'purple' : r.role === 'landlord' ? 'brand' : 'blue'}>{ROLES[r.role]}</Badge>
                  ),
                },
                { key: 's', header: 'Status', render: (r) => <StatusBadge map={USER_STATUS} value={r.status} /> },
                { key: 'c', header: 'Joined', render: (r) => dateShort(r.createdAt) },
                { key: 'l', header: 'Last sign-in', render: (r) => (r.lastLoginAt ? timeAgo(r.lastLoginAt) : 'Never') },
              ]}
            />
            <Pagination meta={list.data.meta} onPage={(n) => set({ page: String(n) })} />
          </>
        )}
      </Card>
      <CreateUser open={create} onClose={() => setCreate(false)} />
    </>
  );
}
