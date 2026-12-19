import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../../api/client';
import { useResource } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import {
  Alert,
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageSpinner,
  Select,
  Textarea,
  Toggle,
} from '../../components/ui';
import { PROPERTY_TYPES } from '../../lib/constants';
import { titleCase } from '../../lib/format';

const num = (min, max, label) =>
  z.coerce
    .number({ invalid_type_error: `${label} must be a number` })
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} is too large`);
const schema = z.object({
  title: z.string().trim().min(2, 'Enter a title (2+ characters)').max(150),
  address: z.string().trim().min(3, 'Enter the address').max(300),
  description: z.string().trim().max(3000).optional(),
  propertyType: z.enum(PROPERTY_TYPES),
  rentAmount: num(0, 100000000, 'Rent'),
  bedrooms: num(0, 50, 'Bedrooms'),
  bathrooms: num(0, 50, 'Bathrooms'),
  amenities: z.array(z.string()).max(30),
  autoGenerate: z.boolean(),
  billingDay: num(1, 28, 'Billing day'),
  dueDaysAfterBilling: num(0, 60, 'Due days'),
});

function AmenityInput({ value, onChange }) {
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim();
    if (t && !value.includes(t) && value.length < 30) onChange([...value, t.slice(0, 60)]);
    setText('');
  };
  return (
    <div>
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder="e.g. Parking, Wi-Fi, Balcony"
          aria-label="Add an amenity"
        />
        <Button variant="secondary" onClick={add}>
          Add
        </Button>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {value.map((a) => (
          <li
            key={a}
            className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700"
          >
            {a}
            <button type="button" aria-label={`Remove ${a}`} onClick={() => onChange(value.filter((x) => x !== a))}>
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PropertyForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const existing = useResource('properties', `/properties/${id}`, { enabled: editing });
  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      address: '',
      description: '',
      propertyType: 'apartment',
      rentAmount: '',
      bedrooms: 1,
      bathrooms: 1,
      amenities: [],
      autoGenerate: false,
      billingDay: 1,
      dueDaysAfterBilling: 7,
    },
  });
  useEffect(() => {
    const p = existing.data;
    if (p)
      reset({
        title: p.title,
        address: p.address,
        description: p.description || '',
        propertyType: p.propertyType,
        rentAmount: p.rentAmount,
        bedrooms: p.bedrooms,
        bathrooms: p.bathrooms,
        amenities: p.amenities || [],
        autoGenerate: !!p.rentSettings?.autoGenerate,
        billingDay: p.rentSettings?.billingDay ?? 1,
        dueDaysAfterBilling: p.rentSettings?.dueDaysAfterBilling ?? 7,
      });
  }, [existing.data, reset]);

  const m = useMutation({
    mutationFn: (v) => {
      const { autoGenerate, billingDay, dueDaysAfterBilling, ...rest } = v;
      const body = { ...rest, rentSettings: { autoGenerate, billingDay, dueDaysAfterBilling } };
      return editing ? api.patch(`/properties/${id}`, body) : api.post('/properties', body);
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['properties'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(editing ? 'Property updated' : 'Property created. You can now add photos and tenants.');
      nav(`/app/properties/${r.data.data._id}`);
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      const map = {
        'rentSettings.billingDay': 'billingDay',
        'rentSettings.dueDaysAfterBilling': 'dueDaysAfterBilling',
        'rentSettings.autoGenerate': 'autoGenerate',
      };
      const fe = Object.fromEntries(Object.entries(n.fieldErrors).map(([k, v]) => [map[k] || k, v]));
      if (!applyFieldErrors(setError, fe)) toast.error(n.message);
    },
  });

  if (editing && existing.isLoading) return <PageSpinner />;
  if (editing && existing.isError) return <ErrorState error={existing.error} onRetry={existing.refetch} />;
  const auto = watch('autoGenerate');
  return (
    <>
      <PageHeader
        back={{
          to: editing ? `/app/properties/${id}` : '/app/properties',
          label: editing ? 'Back to property' : 'All properties',
        }}
        title={editing ? 'Edit property' : 'Add a property'}
        subtitle="Tell tenants what they're renting."
      />
      <form onSubmit={handleSubmit((v) => m.mutate(v))} noValidate className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-5 p-6 lg:col-span-2">
          <h2 className="text-lg font-bold">Basics</h2>
          <Field label="Title" required error={errors.title?.message}>
            <Input placeholder="Sunny 2BHK near the park" {...register('title')} />
          </Field>
          <Field label="Address" required error={errors.address?.message}>
            <Input autoComplete="street-address" {...register('address')} />
          </Field>
          <Field label="Description" error={errors.description?.message}>
            <Textarea rows={5} placeholder="Tell tenants about the home, neighbourhood and rules." {...register('description')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Property type" error={errors.propertyType?.message}>
              <Select {...register('propertyType')}>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {titleCase(t)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Monthly rent" required error={errors.rentAmount?.message}>
              <Input type="number" inputMode="decimal" min="0" step="0.01" {...register('rentAmount')} />
            </Field>
            <Field label="Bedrooms" error={errors.bedrooms?.message}>
              <Input type="number" min="0" {...register('bedrooms')} />
            </Field>
            <Field label="Bathrooms" error={errors.bathrooms?.message}>
              <Input type="number" min="0" step="0.5" {...register('bathrooms')} />
            </Field>
          </div>
          <Field label="Amenities" error={errors.amenities?.message}>
            <Controller
              control={control}
              name="amenities"
              render={({ field }) => <AmenityInput value={field.value} onChange={field.onChange} />}
            />
          </Field>
        </Card>
        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <h2 className="text-lg font-bold">Automatic invoicing</h2>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">Generate invoices monthly</p>
                <p className="text-sm text-slate-500">Every active tenant is invoiced the monthly rent.</p>
              </div>
              <Controller
                control={control}
                name="autoGenerate"
                render={({ field }) => (
                  <Toggle checked={field.value} onChange={field.onChange} label="Generate invoices automatically" />
                )}
              />
            </div>
            <div className={auto ? 'space-y-4' : 'pointer-events-none space-y-4 opacity-50'} aria-disabled={!auto}>
              <Field label="Billing day of month (1–28)" error={errors.billingDay?.message}>
                <Input type="number" min="1" max="28" disabled={!auto} {...register('billingDay')} />
              </Field>
              <Field label="Due days after billing" error={errors.dueDaysAfterBilling?.message}>
                <Input type="number" min="0" max="60" disabled={!auto} {...register('dueDaysAfterBilling')} />
              </Field>
            </div>
          </Card>
          {m.isError && !Object.keys(normalizeApiError(m.error).fieldErrors).length && (
            <Alert tone="error">{normalizeApiError(m.error).message}</Alert>
          )}
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            {editing ? 'Save changes' : 'Create property'}
          </Button>
        </div>
      </form>
    </>
  );
}
