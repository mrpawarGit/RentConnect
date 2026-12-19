import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, MessageSquare, Send, UserCog, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, normalizeApiError } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  Dl,
  ErrorState,
  Field,
  Gallery,
  Input,
  Modal,
  PageHeader,
  PageSpinner,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui';
import { UrgencyBadge } from './Maintenance';
import { MAINT_STATUS, MAINT_STATUSES } from '../../lib/constants';
import { clean } from '../../lib/utils';
import { dateShort, dateTime, timeAgo, titleCase } from '../../lib/format';

const ACTION_LABEL = {
  created: 'Request submitted',
  reviewed: 'Marked as reviewed',
  scheduled: 'Scheduled',
  in_progress: 'Work started',
  resolved: 'Resolved',
  completed: 'Completed',
  cancelled: 'Cancelled',
  assigned: 'Assigned',
  comment: 'Comment',
};

function StatusModal({ open, onClose, req }) {
  const qc = useQueryClient();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: { status: '', note: '', resolutionNotes: '' } });
  const status = watch('status');
  const m = useMutation({
    mutationFn: (v) => api.patch(`/maintenance/${req._id}/status`, clean(v)),
    onSuccess: () => {
      toast.success('Status updated. The tenant was notified.');
      qc.invalidateQueries({ queryKey: ['maintenance'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) toast.error(n.message);
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Update status"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="status" type="submit" loading={m.isPending}>
            Update
          </Button>
        </>
      }
    >
      <form
        id="status"
        noValidate
        onSubmit={handleSubmit((v) => {
          if (!v.status) return setError('status', { message: 'Choose a new status' });
          if (v.status === 'completed' && !v.resolutionNotes.trim())
            return setError('resolutionNotes', { message: 'Add resolution notes so the tenant knows what was done' });
          return m.mutate(v);
        })}
        className="space-y-4"
      >
        <Field label="New status" required error={errors.status?.message}>
          <Select {...register('status')}>
            <option value="">Select…</option>
            {MAINT_STATUSES.filter((s) => s !== req.status).map((s) => (
              <option key={s} value={s}>
                {MAINT_STATUS[s][0]}
              </option>
            ))}
          </Select>
        </Field>
        {status === 'completed' && (
          <Field label="Resolution notes" required error={errors.resolutionNotes?.message}>
            <Textarea rows={3} placeholder="What was done?" {...register('resolutionNotes')} />
          </Field>
        )}
        {(status === 'completed' || status === 'cancelled') && (
          <Alert tone="warn">{titleCase(status)} is final. The request can't be changed afterwards.</Alert>
        )}
        <Field label="Note (optional)" error={errors.note?.message}>
          <Textarea rows={2} {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}
function AssignModal({ open, onClose, req }) {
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
        name: z.string().trim().min(2, 'Enter a name').max(100),
        contact: z.string().max(100).optional(),
        scheduledFor: z.string().optional(),
      })
    ),
    defaultValues: { name: req.assignedTo?.name || '', contact: req.assignedTo?.contact || '' },
  });
  const m = useMutation({
    mutationFn: (v) =>
      api.post(
        `/maintenance/${req._id}/assign`,
        clean({
          name: v.name,
          contact: v.contact,
          scheduledFor: v.scheduledFor ? new Date(v.scheduledFor).toISOString() : undefined,
        })
      ),
    onSuccess: () => {
      toast.success('Task assigned');
      qc.invalidateQueries({ queryKey: ['maintenance'] });
      onClose();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) toast.error(n.message);
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign this task"
      description="Who is going to fix it?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="assign" type="submit" loading={m.isPending}>
            Assign
          </Button>
        </>
      }
    >
      <form id="assign" noValidate onSubmit={handleSubmit((v) => m.mutate(v))} className="space-y-4">
        <Field label="Name / company" required error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Contact (phone or email)">
          <Input {...register('contact')} />
        </Field>
        <Field label="Scheduled for" hint="Setting a date marks the request as scheduled.">
          <Input type="datetime-local" {...register('scheduledFor')} />
        </Field>
      </form>
    </Modal>
  );
}

export default function MaintenanceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [comment, setComment] = useState('');
  const q = useResource('maintenance', `/maintenance/${id}`);
  const inval = () => {
    qc.invalidateQueries({ queryKey: ['maintenance'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const cancel = useMutation({
    mutationFn: () => api.patch(`/maintenance/${id}/status`, { status: 'cancelled', note: 'Cancelled by tenant' }),
    onSuccess: () => {
      toast.success('Request cancelled');
      setModal(null);
      inval();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setModal(null);
    },
  });
  const post = useMutation({
    mutationFn: () => api.post(`/maintenance/${id}/comments`, { note: comment.trim() }),
    onSuccess: () => {
      setComment('');
      inval();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <PageSpinner />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const r = q.data;
  const final = ['completed', 'cancelled'].includes(r.status);
  const owner = user.role === 'landlord';
  const canComment = user.role !== 'admin' && !final;
  return (
    <>
      <PageHeader
        back={{ to: '/app/maintenance', label: 'All requests' }}
        title={
          <span className="flex flex-wrap items-center gap-3 capitalize">
            {r.category} issue
            <StatusBadge map={MAINT_STATUS} value={r.status} />
            <UrgencyBadge value={r.urgency} />
          </span>
        }
        subtitle={`${r.property?.title} · reported ${timeAgo(r.createdAt)}`}
        actions={
          <>
            {owner && !final && (
              <>
                <Button variant="secondary" icon={UserCog} onClick={() => setModal('assign')}>
                  Assign
                </Button>
                <Button icon={CheckCircle2} onClick={() => setModal('status')}>
                  Update status
                </Button>
              </>
            )}
            {user.role === 'tenant' && r.status === 'pending' && (
              <Button variant="secondary" icon={XCircle} className="text-rose-600" onClick={() => setModal('cancel')}>
                Cancel request
              </Button>
            )}
          </>
        }
      />
      {r.status === 'completed' && r.resolutionNotes && (
        <Alert tone="success" title="Resolved" className="mb-5">
          {r.resolutionNotes}
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Description" />
            <div className="space-y-5 p-5">
              <p className="whitespace-pre-line text-slate-700">{r.description}</p>
              {r.attachments?.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">Photos</p>
                  <Gallery urls={r.attachments} alt="Issue photo" />
                </div>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Timeline" subtitle="Every change and comment, in order." />
            <ol className="space-y-0 p-5">
              {r.timeline?.map((t, i) => (
                <li key={t._id || i} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < r.timeline.length - 1 && (
                    <span className="absolute left-[11px] top-6 h-full w-px bg-slate-200" aria-hidden />
                  )}
                  <span
                    className={`relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${t.action === 'comment' ? 'bg-sky-100 text-sky-600' : t.action === 'completed' ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-100 text-brand-600'}`}
                  >
                    {t.action === 'comment' ? (
                      <MessageSquare className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-2.5 w-2.5 fill-current" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {ACTION_LABEL[t.action] || titleCase(t.action)}
                      {t.by && <span className="font-normal text-slate-500"> · {t.by.name}</span>}
                    </p>
                    {t.note && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{t.note}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">{dateTime(t.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
            {canComment && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (comment.trim()) post.mutate();
                }}
                className="flex gap-2 border-t border-slate-100 p-4"
              >
                <Input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment…"
                  maxLength={1000}
                  aria-label="Add a comment"
                />
                <Button type="submit" icon={Send} loading={post.isPending} disabled={!comment.trim()}>
                  Send
                </Button>
              </form>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <Dl
              items={[
                ['Status', <StatusBadge key="s" map={MAINT_STATUS} value={r.status} />],
                ['Urgency', <UrgencyBadge key="u" value={r.urgency} />],
                ['Property', r.property?.title],
                user.role !== 'tenant' && ['Tenant', r.tenant?.name],
                ['Reported', dateTime(r.createdAt)],
                r.completedAt && ['Completed', dateTime(r.completedAt)],
              ]}
            />
          </Card>
          <Card>
            <CardHeader title="Assigned to" />
            <div className="p-5 text-sm">
              {r.assignedTo?.name ? (
                <>
                  <p className="font-semibold text-slate-900">{r.assignedTo.name}</p>
                  {r.assignedTo.contact && <p className="text-slate-600">{r.assignedTo.contact}</p>}
                  {r.assignedTo.scheduledFor && (
                    <p className="mt-1 text-brand-700">Scheduled {dateShort(r.assignedTo.scheduledFor)}</p>
                  )}
                </>
              ) : (
                <p className="text-slate-500">Nobody yet.</p>
              )}
            </div>
          </Card>
        </div>
      </div>
      {modal === 'status' && <StatusModal open onClose={() => setModal(null)} req={r} />}
      {modal === 'assign' && <AssignModal open onClose={() => setModal(null)} req={r} />}
      <ConfirmDialog
        open={modal === 'cancel'}
        onClose={() => setModal(null)}
        title="Cancel this request?"
        confirmLabel="Cancel request"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      >
        You can only cancel while your landlord hasn't picked it up. Cancelled requests can't be reopened.
      </ConfirmDialog>
    </>
  );
}
