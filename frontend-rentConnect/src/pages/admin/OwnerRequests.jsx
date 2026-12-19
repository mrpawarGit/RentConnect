import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, UserPlus, X } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../api/errors';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  PageHeader,
  PageSpinner,
  Pagination,
  StatusBadge,
  Tabs,
  Textarea,
} from '../../components/ui';
import { REQUEST_STATUS } from '../../lib/constants';
import { dateTime, timeAgo } from '../../lib/format';

export default function OwnerRequests() {
  const qc = useQueryClient();
  const toast = useToast();
  const [p, set] = useUrlState({ page: '1', status: 'pending' });
  const [reject, setReject] = useState(null);
  const [created, setCreated] = useState(null);
  const q = useList('owner-requests', '/admin/owner-requests', { page: p.page, limit: 10, status: p.status });
  const inval = () => {
    qc.invalidateQueries({ queryKey: ['owner-requests'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['users'] });
  };
  const approve = useMutation({
    mutationFn: (id) => api.post(`/admin/owner-requests/${id}/approve`),
    onSuccess: (r) => {
      setCreated(r.data.data);
      inval();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      inval();
    },
  });
  const rej = useMutation({
    mutationFn: ({ id, reason }) => api.post(`/admin/owner-requests/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Request rejected');
      setReject(null);
      inval();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();
  return (
    <>
      <PageHeader
        title="Owner requests"
        subtitle="People asking for a property-owner account. Approving creates the account with a one-time temporary password."
      />
      <div className="mb-5">
        <Tabs
          value={p.status}
          onChange={(v) => set({ status: v })}
          tabs={[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ]}
        />
      </div>
      {q.isLoading ? (
        <PageSpinner />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={q.refetch} />
        </Card>
      ) : q.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserPlus}
            title={p.status === 'pending' ? 'No pending requests' : 'Nothing here'}
            text="New owner requests show up here and in your notifications."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {q.data.items.map((r) => (
            <Card key={r._id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-bold text-slate-900">{r.name}</h2>
                    <StatusBadge map={REQUEST_STATUS} value={r.status} />
                  </div>
                  <p className="text-sm text-slate-600">
                    <a className="text-brand-600 hover:underline" href={`mailto:${r.email}`}>
                      {r.email}
                    </a>
                    {r.phone && ` · ${r.phone}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Requested {timeAgo(r.createdAt)}
                    {r.propertyCount != null && ` · manages ${r.propertyCount} propert${r.propertyCount === 1 ? 'y' : 'ies'}`}
                  </p>
                  {r.message && (
                    <p className="mt-3 max-w-2xl whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                      {r.message}
                    </p>
                  )}
                  {r.status === 'rejected' && <p className="mt-3 text-sm text-rose-600">Reason: {r.rejectionReason}</p>}
                  {r.reviewedAt && <p className="mt-1 text-xs text-slate-400">Reviewed {dateTime(r.reviewedAt)}</p>}
                </div>
                {r.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      icon={X}
                      className="text-rose-600"
                      onClick={() => {
                        reset();
                        setReject(r);
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="success"
                      icon={Check}
                      loading={approve.isPending && approve.variables === r._id}
                      onClick={() => approve.mutate(r._id)}
                    >
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
          <Card>
            <Pagination meta={q.data.meta} onPage={(n) => set({ page: String(n) })} />
          </Card>
        </div>
      )}
      <Modal
        open={!!reject}
        onClose={() => setReject(null)}
        title="Reject request"
        size="sm"
        description={reject?.email}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReject(null)}>
              Cancel
            </Button>
            <Button form="rej" type="submit" variant="danger" loading={rej.isPending}>
              Reject request
            </Button>
          </>
        }
      >
        <form id="rej" noValidate onSubmit={handleSubmit((v) => rej.mutate({ id: reject._id, reason: v.reason }))}>
          <Field label="Reason" required error={errors.reason?.message}>
            <Textarea
              rows={3}
              data-autofocus
              {...register('reason', {
                required: 'Please give a reason',
                minLength: { value: 3, message: 'At least 3 characters' },
              })}
            />
          </Field>
        </form>
      </Modal>
      <Modal
        open={!!created}
        onClose={() => setCreated(null)}
        title="Owner account created"
        footer={<Button onClick={() => setCreated(null)}>I've saved these details</Button>}
      >
        {created && (
          <div className="space-y-4">
            <Alert tone="warn" title="Shown only once">
              Copy these details and send them to the owner securely. The password can't be shown again; they must replace it at
              first sign-in.
            </Alert>
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <p>
                <span className="text-slate-500">Name:</span> <strong>{created.user.name}</strong>
              </p>
              <p className="mt-1">
                <span className="text-slate-500">Email:</span> <strong>{created.user.email}</strong>
              </p>
              <p className="mt-1">
                <span className="text-slate-500">Temporary password:</span>{' '}
                <code className="select-all rounded bg-white px-2 py-0.5 text-base font-bold ring-1 ring-slate-200">
                  {created.temporaryPassword}
                </code>
              </p>
            </div>
            <Button
              variant="secondary"
              icon={Copy}
              onClick={() =>
                navigator.clipboard
                  ?.writeText(`Email: ${created.user.email}\nTemporary password: ${created.temporaryPassword}`)
                  .then(() => toast.success('Copied to clipboard'))
              }
            >
              Copy details
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
