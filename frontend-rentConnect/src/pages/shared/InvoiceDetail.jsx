import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, Clock, Download, Edit3, FileText, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { useResource } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError, errorMessage } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Dl,
  ErrorState,
  Field,
  FileDrop,
  Gallery,
  Input,
  Modal,
  PageHeader,
  PageSpinner,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui';
import { downloadFile, openFile, validateFiles } from '../../lib/files';
import { clean } from '../../lib/utils';
import { INVOICE_STATUS, PAYMENT_STATUS, PAY_METHODS } from '../../lib/constants';
import { dateShort, dateTime, daysUntil, money, monthLabel, toInputDate } from '../../lib/format';

const isPdf = (u = '') => u.toLowerCase().endsWith('.pdf');

/* ----------------------------- tenant: submit payment claim ----------------------------- */
const claimSchema = z.object({
  method: z.string().min(1),
  transactionReference: z.string().max(120).optional(),
  note: z.string().max(500).optional(),
});
function ClaimModal({ open, onClose, invoice }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [fileErrs, setFileErrs] = useState([]);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(claimSchema), defaultValues: { method: 'bank_transfer' } });
  const ref = watch('transactionReference');
  const m = useMutation({
    mutationFn: (v) => {
      const fd = new FormData();
      fd.append('method', v.method);
      if (v.transactionReference) fd.append('transactionReference', v.transactionReference);
      if (v.note) fd.append('note', v.note);
      if (files[0]) fd.append('proof', files[0]);
      return api.post(`/invoices/${invoice._id}/payment-claims`, fd);
    },
    onSuccess: () => {
      toast.success('Payment submitted. Your landlord will verify it.');
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setFiles([]);
      onClose();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) toast.error(n.message);
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
  const submit = (v) => {
    if (!v.transactionReference && !files.length)
      return setError('transactionReference', { message: 'Add a transaction reference or upload a proof of payment' });
    return m.mutate(v);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Submit your payment"
      description={`Invoice ${invoice.invoiceNumber} · ${money(invoice.amount, invoice.currency)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="claim" type="submit" loading={m.isPending} icon={Upload}>
            Submit for verification
          </Button>
        </>
      }
    >
      <Alert tone="info" className="mb-5">
        Pay your landlord the usual way, then tell us how. They'll check it and confirm. The invoice becomes <strong>paid</strong>{' '}
        only after they verify.
      </Alert>
      <form id="claim" onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <Field label="How did you pay?" error={errors.method?.message}>
          <Select {...register('method')}>
            {PAY_METHODS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Transaction reference"
          error={errors.transactionReference?.message}
          hint="Reference number, UTR or receipt number, if you have one."
        >
          <Input maxLength={120} {...register('transactionReference')} />
        </Field>
        <Field label={`Proof of payment${ref ? ' (optional)' : ''}`}>
          <FileDrop
            files={files}
            max={1}
            allowPdf
            label="Upload screenshot or receipt"
            errors={fileErrs}
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(f, removed) => {
              if (removed) return setFiles(f);
              const { accepted, errors: e } = validateFiles(f, { allowPdf: true, max: 1 });
              setFileErrs(e);
              if (accepted.length) setFiles(accepted.slice(0, 1));
            }}
          />
        </Field>
        <Field label="Note to landlord" error={errors.note?.message}>
          <Textarea rows={2} {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}

/* ----------------------------- tenant: request delay ----------------------------- */
function DelayModal({ open, onClose, invoice }) {
  const qc = useQueryClient();
  const toast = useToast();
  const schema = z.object({
    reason: z.string().trim().min(3, 'Please explain briefly (3+ characters)').max(1000),
    requestedDueDate: z
      .string()
      .optional()
      .refine((v) => !v || new Date(v) > new Date(invoice.dueDate), 'The new date must be after the current due date'),
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const m = useMutation({
    mutationFn: (v) =>
      api.post(
        `/invoices/${invoice._id}/delay-requests`,
        clean({
          reason: v.reason,
          requestedDueDate: v.requestedDueDate ? new Date(`${v.requestedDueDate}T12:00:00`).toISOString() : undefined,
        })
      ),
    onSuccess: () => {
      toast.success('Delay requested. Your landlord was notified.');
      qc.invalidateQueries({ queryKey: ['invoices'] });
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
      title="Request more time"
      description={`Currently due ${dateShort(invoice.dueDate)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="delay" type="submit" loading={m.isPending} icon={CalendarClock}>
            Send request
          </Button>
        </>
      }
    >
      <form id="delay" onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-5">
        <Field label="Why do you need more time?" required error={errors.reason?.message}>
          <Textarea rows={3} {...register('reason')} />
        </Field>
        <Field label="Proposed new due date" error={errors.requestedDueDate?.message}>
          <Input
            type="date"
            min={toInputDate(new Date(new Date(invoice.dueDate).getTime() + 86400000))}
            {...register('requestedDueDate')}
          />
        </Field>
      </form>
    </Modal>
  );
}

/* ----------------------------- landlord/admin: review ----------------------------- */
function RejectModal({ open, onClose, invoiceId, title, label, endpoint, field, successMsg, required = true }) {
  const qc = useQueryClient();
  const toast = useToast();
  const schema = z.object({
    text: required
      ? z.string().trim().min(3, 'Please give a short reason (3+ characters)').max(500)
      : z.string().max(500).optional(),
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const m = useMutation({
    mutationFn: (v) => api.post(`/invoices/${invoiceId}/${endpoint}`, clean({ [field]: v.text })),
    onSuccess: () => {
      toast.success(successMsg);
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      reset();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form={`f-${endpoint}`} type="submit" variant="danger" loading={m.isPending}>
            {title}
          </Button>
        </>
      }
    >
      <form id={`f-${endpoint}`} onSubmit={handleSubmit((v) => m.mutate(v))} noValidate>
        <Field label={label} required={required} error={errors.text?.message}>
          <Textarea rows={3} data-autofocus {...register('text')} />
        </Field>
      </form>
    </Modal>
  );
}
function ApproveDelayModal({ open, onClose, invoice }) {
  const qc = useQueryClient();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: { approvedDueDate: toInputDate(invoice.requestedDueDate), note: '' } });
  const m = useMutation({
    mutationFn: (v) =>
      api.post(
        `/invoices/${invoice._id}/approve-delay`,
        clean({
          approvedDueDate: v.approvedDueDate ? new Date(`${v.approvedDueDate}T12:00:00`).toISOString() : undefined,
          note: v.note,
        })
      ),
    onSuccess: () => {
      toast.success('Delay approved. The tenant was notified.');
      qc.invalidateQueries({ queryKey: ['invoices'] });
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
      title="Approve delay"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="approve" type="submit" variant="success" loading={m.isPending}>
            Approve
          </Button>
        </>
      }
    >
      <form id="approve" onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
        <Field
          label="New due date"
          error={errors.approvedDueDate?.message}
          hint={`Current due date: ${dateShort(invoice.dueDate)}`}
        >
          <Input type="date" {...register('approvedDueDate')} />
        </Field>
        <Field label="Note to tenant (optional)">
          <Textarea rows={2} {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}
function EditModal({ open, onClose, invoice, isAdmin }) {
  const qc = useQueryClient();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: {
      amount: invoice.amount,
      dueDate: toInputDate(invoice.dueDate),
      notes: invoice.notes || '',
      status: '',
      reason: '',
    },
  });
  const m = useMutation({
    mutationFn: (v) =>
      api.patch(
        `/invoices/${invoice._id}`,
        clean({
          amount: Number(v.amount),
          dueDate: v.dueDate ? new Date(`${v.dueDate}T12:00:00`).toISOString() : undefined,
          notes: v.notes,
          status: isAdmin ? v.status : undefined,
          reason: isAdmin ? v.reason : undefined,
        })
      ),
    onSuccess: () => {
      toast.success(isAdmin ? 'Correction recorded in the audit log' : 'Invoice updated');
      qc.invalidateQueries({ queryKey: ['invoices'] });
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
      title={isAdmin ? 'Administrative correction' : 'Edit invoice'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="edit" type="submit" loading={m.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="edit"
        onSubmit={handleSubmit((v) => {
          if (isAdmin && !v.reason?.trim()) return setError('reason', { message: 'A reason is required for corrections' });
          return m.mutate(v);
        })}
        noValidate
        className="space-y-4"
      >
        {isAdmin && <Alert tone="warn">Corrections are recorded in the audit log with your reason.</Alert>}
        <Field label="Amount" error={errors.amount?.message}>
          <Input type="number" step="0.01" min="0" {...register('amount')} />
        </Field>
        <Field label="Due date">
          <Input type="date" {...register('dueDate')} />
        </Field>
        <Field label="Notes">
          <Textarea rows={2} {...register('notes')} />
        </Field>
        {isAdmin && (
          <>
            <Field label="Set status (optional)">
              <Select {...register('status')}>
                <option value="">Leave unchanged</option>
                <option value="unpaid">Unpaid</option>
                <option value="overdue">Overdue</option>
                <option value="paid">Paid</option>
              </Select>
            </Field>
            <Field label="Reason" required error={errors.reason?.message}>
              <Textarea rows={2} {...register('reason')} />
            </Field>
          </>
        )}
      </form>
    </Modal>
  );
}

/* ----------------------------- page ----------------------------- */
export default function InvoiceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const q = useResource('invoices', `/invoices/${id}`);
  const verify = useMutation({
    mutationFn: () => api.post(`/invoices/${id}/verify-payment`, {}),
    onSuccess: () => {
      toast.success('Payment verified. A receipt was issued.');
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
  const rejectDelay = useMutation({
    mutationFn: () => api.post(`/invoices/${id}/reject-delay`, {}),
    onSuccess: () => {
      toast.success('Delay request declined');
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const [busyDoc, setBusyDoc] = useState('');
  const doc = async (type) => {
    setBusyDoc(type);
    try {
      await downloadFile(`/api/v1/invoices/${id}/document?type=${type}`, `${type}-${id}.pdf`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyDoc('');
    }
  };

  if (q.isLoading) return <PageSpinner />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const inv = q.data;
  const isTenant = user.role === 'tenant';
  const isAdmin = user.role === 'admin';
  const canReview = !isTenant;
  const pending = inv.payments?.find((p) => p.status === 'pending');
  const lastRejected = !pending && inv.payments?.find((p) => p.status === 'rejected');
  const payable = ['unpaid', 'overdue', 'delayed'].includes(inv.status);
  const verified = inv.payments?.find((p) => p.status === 'verified');
  const days = daysUntil(inv.dueDate);
  const editable = (user.role === 'landlord' && ['unpaid', 'overdue', 'delayed'].includes(inv.status)) || isAdmin;

  return (
    <>
      <PageHeader
        back={{ to: '/app/invoices', label: 'All invoices' }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {inv.invoiceNumber}
            <StatusBadge map={INVOICE_STATUS} value={inv.status} />
          </span>
        }
        subtitle={`${monthLabel(inv.billingMonth)} · ${inv.property?.title}`}
        actions={
          <>
            <Button variant="secondary" icon={Download} loading={busyDoc === 'invoice'} onClick={() => doc('invoice')}>
              Invoice PDF
            </Button>
            {inv.status === 'paid' && verified && (
              <Button variant="secondary" icon={FileText} loading={busyDoc === 'receipt'} onClick={() => doc('receipt')}>
                Receipt PDF
              </Button>
            )}
            {editable && (
              <Button variant="secondary" icon={Edit3} onClick={() => setModal('edit')}>
                {isAdmin ? 'Correct' : 'Edit'}
              </Button>
            )}
          </>
        }
      />

      {inv.status === 'pending_verification' &&
        (isTenant ? (
          <Alert tone="purple" title="Awaiting your landlord’s verification" className="mb-5">
            You submitted a payment. The invoice will be marked paid once your landlord confirms it.
          </Alert>
        ) : null)}
      {isTenant && lastRejected && payable && (
        <Alert tone="error" title="Your last payment claim was rejected" className="mb-5">
          {lastRejected.rejectionReason || 'No reason given.'} You can submit it again below.
        </Alert>
      )}
      {inv.delayDecision && !inv.delayRequested && (
        <Alert
          tone={inv.delayDecision === 'approved' ? 'success' : 'warn'}
          className="mb-5"
          title={`Delay request ${inv.delayDecision}`}
        >
          {inv.delayDecision === 'approved' ? `New due date: ${dateShort(inv.dueDate)}. ` : ''}
          {inv.delayDecisionNote}
        </Alert>
      )}

      {/* tenant actions */}
      {isTenant && payable && (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm text-slate-500">Amount due</p>
            <p className="text-3xl font-extrabold text-slate-900">{money(inv.amount, inv.currency)}</p>
            <p className={`text-sm font-semibold ${days < 0 ? 'text-rose-600' : 'text-slate-600'}`}>
              {days < 0
                ? `${Math.abs(days)} days overdue`
                : days === 0
                  ? 'Due today'
                  : `Due ${dateShort(inv.dueDate)} · in ${days} days`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!inv.delayRequested && (
              <Button variant="secondary" icon={Clock} onClick={() => setModal('delay')}>
                Request delay
              </Button>
            )}
            <Button icon={Upload} onClick={() => setModal('claim')}>
              I've paid, submit payment
            </Button>
          </div>
        </Card>
      )}
      {isTenant && inv.delayRequested && (
        <Alert tone="warn" title="Delay requested" className="mb-5">
          Waiting for your landlord to respond. Requested date:{' '}
          {inv.requestedDueDate ? dateShort(inv.requestedDueDate) : 'not specified'}.
        </Alert>
      )}

      {/* owner review panels */}
      {canReview && pending && (
        <Card className="mb-6 border-violet-200 ring-1 ring-violet-100">
          <CardHeader
            title="Payment claim awaiting verification"
            subtitle={`Submitted ${dateTime(pending.createdAt)}`}
            action={<Badge tone="purple">Needs review</Badge>}
          />
          <div className="grid gap-6 p-5 lg:grid-cols-2">
            <Dl
              items={[
                ['Amount', money(pending.amount, inv.currency)],
                ['Method', PAY_METHODS.find(([v]) => v === pending.method)?.[1] || pending.method],
                ['Reference', pending.transactionReference || '—'],
                ['Tenant note', pending.note || '—'],
              ]}
            />
            <div>
              {pending.proofAttachment ? (
                isPdf(pending.proofAttachment) ? (
                  <Button
                    variant="secondary"
                    icon={FileText}
                    onClick={() => openFile(pending.proofAttachment).catch((e) => toast.error(errorMessage(e)))}
                  >
                    Open proof (PDF)
                  </Button>
                ) : (
                  <Gallery urls={[pending.proofAttachment]} alt="Payment proof" />
                )
              ) : (
                <p className="text-sm text-slate-500">No proof uploaded.</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
            <Button variant="danger" icon={XCircle} onClick={() => setModal('reject')}>
              Reject
            </Button>
            <Button variant="success" icon={ShieldCheck} loading={verify.isPending} onClick={() => verify.mutate()}>
              Verify payment
            </Button>
          </div>
        </Card>
      )}
      {user.role === 'landlord' && inv.delayRequested && (
        <Card className="mb-6 border-amber-200 ring-1 ring-amber-100">
          <CardHeader
            title="Delay request"
            subtitle="The tenant is asking for more time."
            action={<Badge tone="amber">Needs decision</Badge>}
          />
          <div className="p-5">
            <Dl
              items={[
                ['Reason', inv.delayReason],
                ['Requested new date', inv.requestedDueDate ? dateShort(inv.requestedDueDate) : 'Not specified'],
                ['Current due date', dateShort(inv.dueDate)],
              ]}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
            <Button variant="secondary" loading={rejectDelay.isPending} onClick={() => rejectDelay.mutate()}>
              Decline
            </Button>
            <Button variant="success" icon={CheckCircle2} onClick={() => setModal('approve')}>
              Approve
            </Button>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Invoice details" />
          <div className="p-5">
            <Dl
              items={[
                [
                  'Amount',
                  <span key="a" className="text-lg font-extrabold">
                    {money(inv.amount, inv.currency)}
                  </span>,
                ],
                ['Status', <StatusBadge key="s" map={INVOICE_STATUS} value={inv.status} />],
                ['Billing month', monthLabel(inv.billingMonth)],
                ['Due date', dateShort(inv.dueDate)],
                ['Property', inv.property?.title],
                [
                  'Tenant',
                  !isTenant ? (
                    <Link key="t" className="text-brand-700 hover:underline" to={`/app/tenants/${inv.tenant?._id}`}>
                      {inv.tenant?.name}
                    </Link>
                  ) : (
                    inv.tenant?.name
                  ),
                ],
                ['Landlord', inv.landlord?.name],
                inv.paidAt && ['Paid on', dateTime(inv.paidAt)],
                inv.notes && ['Notes', inv.notes],
              ]}
            />
          </div>
        </Card>
        <Card className="h-fit">
          <CardHeader title="Payment history" />
          {inv.payments?.length ? (
            <ol className="divide-y divide-slate-100">
              {inv.payments.map((p) => (
                <li key={p._id} className="space-y-1 px-5 py-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{money(p.amount, inv.currency)}</span>
                    <StatusBadge map={PAYMENT_STATUS} value={p.status} />
                  </div>
                  <p className="text-xs text-slate-500">Submitted {dateTime(p.createdAt)}</p>
                  {p.status === 'verified' && (
                    <p className="text-xs text-emerald-700">
                      Verified {dateTime(p.verifiedAt)} · {p.receipt?.receiptNumber}
                    </p>
                  )}
                  {p.status === 'rejected' && <p className="text-xs text-rose-600">Rejected: {p.rejectionReason}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="p-5 text-sm text-slate-500">No payment activity yet.</p>
          )}
        </Card>
      </div>

      {modal === 'claim' && <ClaimModal open onClose={() => setModal(null)} invoice={inv} />}
      {modal === 'delay' && <DelayModal open onClose={() => setModal(null)} invoice={inv} />}
      {modal === 'edit' && <EditModal open onClose={() => setModal(null)} invoice={inv} isAdmin={isAdmin} />}
      {modal === 'approve' && <ApproveDelayModal open onClose={() => setModal(null)} invoice={inv} />}
      <RejectModal
        open={modal === 'reject'}
        onClose={() => setModal(null)}
        invoiceId={id}
        title="Reject payment"
        label="Reason (the tenant will see this)"
        endpoint="reject-payment"
        field="reason"
        successMsg="Payment rejected. The tenant can resubmit."
      />
    </>
  );
}
