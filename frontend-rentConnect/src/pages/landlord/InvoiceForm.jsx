import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import { Alert, Button, Card, EmptyState, Field, Input, PageHeader, PageSpinner, Select, Textarea } from '../../components/ui';
import { clean } from '../../lib/utils';
import { currentMonth, money } from '../../lib/format';

const schema = z.object({
  propertyId: z.string().min(1, 'Choose a property'),
  tenantId: z.string().min(1, 'Choose a tenant'),
  billingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose the billing month'),
  dueDate: z.string().min(1, 'Choose a due date'),
  amount: z.union([z.literal(''), z.coerce.number().min(0, 'Amount can’t be negative')]).optional(),
  notes: z.string().max(1000).optional(),
});

export default function InvoiceForm() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const props = useQuery({
    queryKey: ['properties', 'select'],
    queryFn: async () => (await api.get('/properties', { params: { limit: 100, status: 'occupied' } })).data.data,
  });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      propertyId: sp.get('property') || '',
      tenantId: '',
      billingMonth: currentMonth(),
      dueDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
      amount: '',
      notes: '',
    },
  });
  const propertyId = watch('propertyId');
  const property = useMemo(() => props.data?.find((p) => p._id === propertyId), [props.data, propertyId]);
  const tenants = property?.tenants || [];

  const m = useMutation({
    mutationFn: (v) =>
      api.post(
        '/invoices',
        clean({ ...v, amount: v.amount === '' ? undefined : v.amount, dueDate: new Date(`${v.dueDate}T12:00:00`).toISOString() })
      ),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Invoice created and the tenant was notified');
      nav(`/app/invoices/${r.data.data._id}`);
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors))
        toast.error(n.status === 409 ? 'An invoice for this tenant, property and month already exists.' : n.message);
    },
  });

  if (props.isLoading) return <PageSpinner />;
  if (!props.data?.length)
    return (
      <>
        <PageHeader back={{ to: '/app/invoices', label: 'Invoices' }} title="New invoice" />
        <Card>
          <EmptyState
            title="You need an occupied property first"
            text="Add a property and assign a tenant before creating invoices."
          />
        </Card>
      </>
    );
  return (
    <>
      <PageHeader
        back={{ to: '/app/invoices', label: 'Invoices' }}
        title="New invoice"
        subtitle="The tenant is notified as soon as it's created."
      />
      <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-5 p-6 lg:col-span-2">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Property" required error={errors.propertyId?.message}>
              <Select {...register('propertyId', { onChange: () => setValue('tenantId', '') })}>
                <option value="">Select a property</option>
                {props.data.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tenant" required error={errors.tenantId?.message}>
              <Select disabled={!propertyId} {...register('tenantId')}>
                <option value="">{propertyId ? 'Select a tenant' : 'Choose a property first'}</option>
                {tenants.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Billing month" required error={errors.billingMonth?.message}>
              <Input type="month" {...register('billingMonth')} />
            </Field>
            <Field label="Due date" required error={errors.dueDate?.message}>
              <Input type="date" {...register('dueDate')} />
            </Field>
            <Field
              label="Amount"
              error={errors.amount?.message}
              hint={property ? `Leave empty to use the monthly rent (${money(property.rentAmount)}).` : undefined}
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder={property ? String(property.rentAmount) : ''}
                {...register('amount')}
              />
            </Field>
          </div>
          <Field label="Notes" error={errors.notes?.message}>
            <Textarea rows={3} placeholder="Optional message shown on the invoice" {...register('notes')} />
          </Field>
        </Card>
        <div className="space-y-4">
          <Alert tone="info" title="Good to know">
            Only one invoice is allowed per tenant, property and month. Want this automated? Turn on automatic invoicing in the
            property settings.
          </Alert>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Create invoice
          </Button>
        </div>
      </form>
    </>
  );
}
