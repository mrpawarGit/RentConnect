import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError } from '../../api/errors';
import { applyFieldErrors } from '../../components/forms';
import { Alert, Button, Card, EmptyState, Field, FileDrop, PageHeader, PageSpinner, Select, Textarea } from '../../components/ui';
import { validateFiles } from '../../lib/files';
import { MAINT_CATEGORIES, URGENCY } from '../../lib/constants';
import { titleCase } from '../../lib/format';

const schema = z.object({
  propertyId: z.string().min(1, 'Choose the property'),
  category: z.enum(MAINT_CATEGORIES, { message: 'Choose a category' }),
  urgency: z.enum(['low', 'medium', 'high', 'emergency']),
  description: z.string().trim().min(5, 'Please describe the problem (5+ characters)').max(3000),
});

export default function MaintenanceNew() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [fileErrs, setFileErrs] = useState([]);
  const props = useQuery({
    queryKey: ['properties', 'mine'],
    queryFn: async () => (await api.get('/tenants/properties')).data.data,
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { urgency: 'low', category: '', propertyId: '' } });
  const m = useMutation({
    mutationFn: (v) => {
      const fd = new FormData();
      Object.entries(v).forEach(([k, val]) => fd.append(k, val));
      files.forEach((f) => fd.append('files', f));
      return api.post('/maintenance', fd);
    },
    onSuccess: (r) => {
      toast.success('Request sent to your landlord');
      qc.invalidateQueries({ queryKey: ['maintenance'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      nav(`/app/maintenance/${r.data.data._id}`);
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      if (!applyFieldErrors(setError, n.fieldErrors)) toast.error(n.message);
    },
  });
  if (props.isLoading) return <PageSpinner />;
  if (!props.data?.length)
    return (
      <>
        <PageHeader back={{ to: '/app/maintenance', label: 'Maintenance' }} title="Report an issue" />
        <Card>
          <EmptyState
            title="You're not assigned to a property"
            text="Once your landlord adds you to a property you can report issues here."
          />
        </Card>
      </>
    );
  return (
    <>
      <PageHeader
        back={{ to: '/app/maintenance', label: 'Maintenance' }}
        title="Report an issue"
        subtitle="The more detail and photos you share, the faster it gets fixed."
      />
      <form
        onSubmit={handleSubmit((v) => m.mutate({ ...v, propertyId: v.propertyId || props.data[0]._id }))}
        noValidate
        className="grid gap-6 lg:grid-cols-3"
      >
        <Card className="space-y-5 p-6 lg:col-span-2">
          <Field label="Property" required error={errors.propertyId?.message}>
            <Select defaultValue={props.data[0]._id} {...register('propertyId')}>
              {props.data.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Category" required error={errors.category?.message}>
              <Select {...register('category')}>
                <option value="">Select…</option>
                {MAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {titleCase(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Urgency" error={errors.urgency?.message}>
              <Select {...register('urgency')}>
                {Object.entries(URGENCY).map(([k, [l]]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="What's wrong?" required error={errors.description?.message}>
            <Textarea
              rows={5}
              placeholder="e.g. The kitchen tap has been dripping since Monday and water is pooling under the sink."
              {...register('description')}
            />
          </Field>
          <Field label="Photos (optional)">
            <FileDrop
              files={files}
              max={5}
              errors={fileErrs}
              label="Add photos of the problem"
              accept="image/jpeg,image/png,image/webp"
              onChange={(f, removed) => {
                if (removed) return setFiles(f);
                const { accepted, errors: e } = validateFiles(f, { max: 5, existing: files.length });
                setFileErrs(e);
                setFiles([...files, ...accepted]);
              }}
            />
          </Field>
        </Card>
        <div className="space-y-4">
          <Alert tone="warn" title="Emergency?">
            For gas leaks, fire, flooding or anything dangerous, call emergency services and your landlord directly first.
          </Alert>
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            Submit request
          </Button>
        </div>
      </form>
    </>
  );
}
