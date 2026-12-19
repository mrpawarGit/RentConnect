import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, Bath, BedDouble, Edit3, ImagePlus, Plus, RotateCcw, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { api, publicUrl } from '../../api/client';
import { useResource, useList } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { normalizeApiError, errorMessage } from '../../api/errors';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  Dl,
  EmptyState,
  ErrorState,
  Field,
  FileDrop,
  Input,
  Modal,
  PageHeader,
  PageSpinner,
  StatusBadge,
  Tabs,
} from '../../components/ui';
import { PropertyThumb } from './Properties';
import { validateFiles } from '../../lib/files';
import { INVOICE_STATUS, MAINT_STATUS, PROPERTY_STATUS } from '../../lib/constants';
import { dateShort, money, titleCase } from '../../lib/format';

function AddTenantModal({ open, onClose, propertyId }) {
  const qc = useQueryClient();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ email: z.string().trim().min(1, 'Enter the tenant’s email').email('Enter a valid email') })),
  });
  const m = useMutation({
    mutationFn: (v) => api.post(`/properties/${propertyId}/tenants`, { email: v.email.toLowerCase() }),
    onSuccess: () => {
      toast.success('Tenant added to the property');
      qc.invalidateQueries({ queryKey: ['properties'] });
      qc.invalidateQueries({ queryKey: ['tenants'] });
      reset();
      onClose();
    },
    onError: (e) => {
      const n = normalizeApiError(e);
      setError('email', {
        message: n.status === 404 ? 'No tenant account uses this email. Ask them to sign up first.' : n.message,
      });
    },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a tenant"
      description="The person must already have a RentConnect tenant account."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button form="add-tenant" type="submit" loading={m.isPending} icon={UserPlus}>
            Add tenant
          </Button>
        </>
      }
    >
      <form id="add-tenant" onSubmit={handleSubmit((v) => m.mutate(v))} noValidate>
        <Field label="Tenant email" error={errors.email?.message}>
          <Input type="email" data-autofocus placeholder="tenant@example.com" {...register('email')} />
        </Field>
      </form>
    </Modal>
  );
}

function ImagesModal({ open, onClose, property }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [errs, setErrs] = useState([]);
  const m = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      files.forEach((f) => fd.append('images', f));
      return api.post(`/properties/${property._id}/images`, fd);
    },
    onSuccess: () => {
      toast.success('Photos uploaded');
      setFiles([]);
      qc.invalidateQueries({ queryKey: ['properties'] });
      onClose();
    },
    onError: (e) => setErrs([errorMessage(e)]),
  });
  const room = 10 - (property.images?.length || 0);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add photos"
      description={`${property.images?.length || 0} of 10 photos used`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!files.length} loading={m.isPending} onClick={() => m.mutate()} icon={ImagePlus}>
            Upload {files.length || ''}
          </Button>
        </>
      }
    >
      <FileDrop
        files={files}
        max={Math.min(5, room)}
        errors={errs}
        label="Choose property photos"
        accept="image/jpeg,image/png,image/webp"
        onChange={(f, removed) => {
          if (removed) return setFiles(f);
          const { accepted, errors } = validateFiles(f, { max: Math.min(5, room), existing: files.length });
          setErrs(errors);
          setFiles([...files, ...accepted]);
        }}
      />
    </Modal>
  );
}

export default function PropertyDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const isOwner = user.role === 'landlord';
  const [tab, setTab] = useState('overview');
  const [add, setAdd] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [removeT, setRemoveT] = useState(null);
  const [del, setDel] = useState(false);
  const q = useResource('properties', `/properties/${id}`);
  const inv = useList('invoices', '/invoices', { property: id, limit: 10 }, { enabled: tab === 'invoices' });
  const mnt = useList('maintenance', '/maintenance', { property: id, limit: 10 }, { enabled: tab === 'maintenance' });

  const inval = () => {
    qc.invalidateQueries({ queryKey: ['properties'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const removeTenant = useMutation({
    mutationFn: (tid) => api.delete(`/properties/${id}/tenants/${tid}`),
    onSuccess: () => {
      toast.success('Tenancy ended. History is kept.');
      setRemoveT(null);
      inval();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setRemoveT(null);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/properties/${id}`),
    onSuccess: (r) => {
      toast.success(r.data.data.archived ? 'Property archived. History was kept.' : 'Property deleted');
      inval();
      nav('/app/properties');
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setDel(false);
    },
  });
  const reactivate = useMutation({
    mutationFn: () => api.post(`/properties/${id}/reactivate`),
    onSuccess: () => {
      toast.success('Property reactivated');
      inval();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const adminStatus = useMutation({
    mutationFn: (status) => api.patch(`/admin/properties/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('Property status updated');
      inval();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <PageSpinner />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const p = q.data;
  const inactive = p.status === 'inactive';

  return (
    <>
      <PageHeader
        back={{ to: '/app/properties', label: 'All properties' }}
        title={p.title}
        subtitle={p.address}
        actions={
          isOwner ? (
            <>
              {inactive ? (
                <Button variant="secondary" icon={RotateCcw} onClick={() => reactivate.mutate()} loading={reactivate.isPending}>
                  Reactivate
                </Button>
              ) : (
                <Button as={Link} to={`/app/properties/${id}/edit`} variant="secondary" icon={Edit3}>
                  Edit
                </Button>
              )}
              <Button variant="ghost" icon={Trash2} className="text-rose-600 hover:bg-rose-50" onClick={() => setDel(true)}>
                Delete / archive
              </Button>
            </>
          ) : (
            <Button
              variant={inactive ? 'success' : 'secondary'}
              icon={inactive ? RotateCcw : Archive}
              onClick={() => adminStatus.mutate(inactive ? 'active' : 'inactive')}
              loading={adminStatus.isPending}
            >
              {inactive ? 'Activate property' : 'Deactivate property'}
            </Button>
          )
        }
      />
      {inactive && (
        <Alert tone="warn" className="mb-5">
          This property is archived/inactive. No new tenants, invoices or edits are possible until it is reactivated.
        </Alert>
      )}
      <div className="mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'overview', label: 'Overview' },
            { value: 'tenants', label: 'Tenants', count: p.tenants?.length },
            { value: 'invoices', label: 'Invoices' },
            { value: 'maintenance', label: 'Maintenance' },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="overflow-hidden lg:col-span-2">
            <PropertyThumb p={p} className="h-64" />
            {p.images?.length > 1 && (
              <ul className="grid grid-cols-4 gap-2 p-3 sm:grid-cols-6">
                {p.images.slice(1).map((u) => (
                  <li key={u}>
                    <img src={publicUrl(u)} alt="" loading="lazy" className="h-16 w-full rounded-lg object-cover" />
                  </li>
                ))}
              </ul>
            )}
            <div className="space-y-5 p-6">
              {isOwner && !inactive && (
                <Button variant="soft" size="sm" icon={ImagePlus} onClick={() => setPhotos(true)}>
                  Add photos
                </Button>
              )}
              <p className="whitespace-pre-line text-slate-700">{p.description || 'No description yet.'}</p>
              {p.amenities?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {p.amenities.map((a) => (
                    <Badge key={a} tone="brand">
                      {a}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </Card>
          <Card className="h-fit">
            <CardHeader title="Details" />
            <div className="p-5">
              <Dl
                items={[
                  ['Status', <StatusBadge key="s" map={PROPERTY_STATUS} value={p.status} />],
                  ['Type', titleCase(p.propertyType)],
                  ['Monthly rent', money(p.rentAmount)],
                  ['Landlord', p.landlord?.name],
                  [
                    'Bedrooms',
                    <span key="b" className="inline-flex items-center gap-1">
                      <BedDouble className="h-4 w-4" />
                      {p.bedrooms}
                    </span>,
                  ],
                  [
                    'Bathrooms',
                    <span key="ba" className="inline-flex items-center gap-1">
                      <Bath className="h-4 w-4" />
                      {p.bathrooms}
                    </span>,
                  ],
                ]}
              />
              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm">
                <p className="font-semibold text-slate-900">Automatic invoicing</p>
                <p className="mt-1 text-slate-600">
                  {p.rentSettings?.autoGenerate
                    ? `On. Generated on day ${p.rentSettings.billingDay} each month, due ${p.rentSettings.dueDaysAfterBilling} days later.`
                    : 'Off. Create invoices manually.'}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'tenants' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Current tenants"
              action={
                isOwner &&
                !inactive && (
                  <Button size="sm" icon={UserPlus} onClick={() => setAdd(true)}>
                    Add tenant
                  </Button>
                )
              }
            />
            {p.tenants?.length ? (
              <DataTable
                caption="Current tenants"
                rows={p.tenants}
                columns={[
                  {
                    key: 'n',
                    header: 'Tenant',
                    render: (t) => (
                      <Link className="font-semibold text-brand-700 hover:underline" to={`/app/tenants/${t._id}`}>
                        {t.name}
                      </Link>
                    ),
                  },
                  { key: 'e', header: 'Email', render: (t) => t.email },
                  { key: 'p', header: 'Phone', render: (t) => t.phone || '—' },
                  {
                    key: 'a',
                    header: '',
                    className: 'text-right',
                    render: (t) =>
                      isOwner && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={UserMinus}
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => setRemoveT(t)}
                        >
                          Remove
                        </Button>
                      ),
                  },
                ]}
              />
            ) : (
              <EmptyState
                icon={UserPlus}
                title="No tenants yet"
                text="Add a registered tenant by email to start invoicing."
                action={
                  isOwner &&
                  !inactive && (
                    <Button icon={Plus} onClick={() => setAdd(true)}>
                      Add tenant
                    </Button>
                  )
                }
              />
            )}
          </Card>
          <Card>
            <CardHeader title="Tenancy history" subtitle="Kept even after tenants move out." />
            {p.tenancyHistory?.length ? (
              <DataTable
                caption="Tenancy history"
                rows={p.tenancyHistory}
                columns={[
                  { key: 'n', header: 'Tenant', render: (t) => t.tenant?.name },
                  { key: 's', header: 'From', render: (t) => dateShort(t.startDate) },
                  { key: 'e', header: 'Until', render: (t) => (t.endDate ? dateShort(t.endDate) : 'Present') },
                  {
                    key: 'st',
                    header: 'Status',
                    render: (t) => (
                      <Badge tone={t.status === 'active' ? 'green' : 'slate'}>{t.status === 'active' ? 'Active' : 'Ended'}</Badge>
                    ),
                  },
                ]}
              />
            ) : (
              <p className="p-6 text-sm text-slate-500">No history yet.</p>
            )}
          </Card>
        </div>
      )}

      {tab === 'invoices' && (
        <Card>
          <CardHeader
            title="Invoices"
            action={
              isOwner &&
              !inactive && (
                <Button as={Link} size="sm" to="/app/invoices/new" icon={Plus}>
                  New invoice
                </Button>
              )
            }
          />
          {inv.isLoading ? (
            <PageSpinner />
          ) : inv.data?.items.length ? (
            <DataTable
              caption="Invoices"
              rows={inv.data.items}
              onRowClick={(r) => nav(`/app/invoices/${r._id}`)}
              columns={[
                { key: 'n', header: 'Invoice', render: (r) => <span className="font-semibold">{r.invoiceNumber}</span> },
                { key: 't', header: 'Tenant', render: (r) => r.tenant?.name },
                { key: 'd', header: 'Due', render: (r) => dateShort(r.dueDate) },
                { key: 'a', header: 'Amount', render: (r) => money(r.amount, r.currency) },
                { key: 's', header: 'Status', render: (r) => <StatusBadge map={INVOICE_STATUS} value={r.status} /> },
              ]}
            />
          ) : (
            <EmptyState title="No invoices for this property" />
          )}
        </Card>
      )}
      {tab === 'maintenance' && (
        <Card>
          <CardHeader title="Maintenance requests" />
          {mnt.isLoading ? (
            <PageSpinner />
          ) : mnt.data?.items.length ? (
            <DataTable
              caption="Maintenance"
              rows={mnt.data.items}
              onRowClick={(r) => nav(`/app/maintenance/${r._id}`)}
              columns={[
                { key: 'c', header: 'Category', render: (r) => <span className="font-semibold capitalize">{r.category}</span> },
                { key: 't', header: 'Tenant', render: (r) => r.tenant?.name },
                {
                  key: 'u',
                  header: 'Urgency',
                  render: (r) => (
                    <Badge tone={r.urgency === 'emergency' ? 'red' : r.urgency === 'high' ? 'amber' : 'slate'}>
                      {titleCase(r.urgency)}
                    </Badge>
                  ),
                },
                { key: 's', header: 'Status', render: (r) => <StatusBadge map={MAINT_STATUS} value={r.status} /> },
              ]}
            />
          ) : (
            <EmptyState title="No maintenance requests" />
          )}
        </Card>
      )}

      <AddTenantModal open={add} onClose={() => setAdd(false)} propertyId={id} />
      {isOwner && <ImagesModal open={photos} onClose={() => setPhotos(false)} property={p} />}
      <ConfirmDialog
        open={!!removeT}
        onClose={() => setRemoveT(null)}
        title="Remove tenant?"
        confirmLabel="Remove tenant"
        loading={removeTenant.isPending}
        onConfirm={() => removeTenant.mutate(removeT._id)}
      >
        <strong>{removeT?.name}</strong> will no longer be linked to this property and can't chat with you. Their invoices,
        payments and tenancy history are kept.
      </ConfirmDialog>
      <ConfirmDialog
        open={del}
        onClose={() => setDel(false)}
        title="Delete or archive this property?"
        confirmLabel="Continue"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      >
        <p>
          A brand-new property with no history is deleted. If it has invoices, tenants or requests it is <strong>archived</strong>{' '}
          instead so your financial history is never lost.
        </p>
        <p className="mt-2">Properties with current tenants or unpaid invoices can't be removed until those are resolved.</p>
      </ConfirmDialog>
    </>
  );
}
