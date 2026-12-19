import { Link, useNavigate } from 'react-router-dom';
import { Bath, BedDouble, Building2, Mail, MapPin, Phone, Plus } from 'lucide-react';
import { useList } from '../../hooks/useApi';
import { useUrlState } from '../../hooks/useUrlState';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../context/AuthContext';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
} from '../../components/ui';
import { publicUrl } from '../../api/client';
import { PROPERTY_STATUS, PROPERTY_TYPES } from '../../lib/constants';
import { money, titleCase } from '../../lib/format';
import { useEffect, useState } from 'react';

export function PropertyThumb({ p, className = 'h-44' }) {
  const img = p.images?.[0];
  return img ? (
    <img src={publicUrl(img)} alt={p.title} loading="lazy" className={`w-full rounded-t-2xl object-cover ${className}`} />
  ) : (
    <div
      className={`grid w-full place-items-center rounded-t-2xl bg-gradient-to-br from-brand-100 via-sky-50 to-emerald-100 text-brand-400 ${className}`}
      aria-hidden
    >
      <Building2 className="h-12 w-12" />
    </div>
  );
}

export default function Properties() {
  const { user } = useAuth();
  const nav = useNavigate();
  const isTenant = user.role === 'tenant';
  const isAdmin = user.role === 'admin';
  const [p, set] = useUrlState({ page: '1', q: '', status: '', propertyType: '' });
  const [q, setQ] = useState(p.q);
  const dq = useDebounce(q);
  useEffect(() => {
    if (dq !== p.q) set({ q: dq });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useList('properties', '/properties', {
    page: p.page,
    limit: isTenant ? 50 : 12,
    q: p.q,
    status: p.status,
    propertyType: p.propertyType,
  });

  return (
    <>
      <PageHeader
        title={isTenant ? 'My home' : 'Properties'}
        subtitle={
          isTenant
            ? 'The place you rent and your landlord’s contact details.'
            : isAdmin
              ? 'Every property on the platform.'
              : 'Manage your portfolio.'
        }
        actions={
          user.role === 'landlord' && (
            <Button as={Link} to="/app/properties/new" icon={Plus}>
              Add property
            </Button>
          )
        }
      />
      {!isTenant && (
        <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <SearchInput value={q} onChange={setQ} placeholder="Search by title or address" />
          <Select aria-label="Status" value={p.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">All statuses</option>
            {Object.entries(PROPERTY_STATUS).map(([k, [l]]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
          <Select aria-label="Type" value={p.propertyType} onChange={(e) => set({ propertyType: e.target.value })}>
            <option value="">All types</option>
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>
                {titleCase(t)}
              </option>
            ))}
          </Select>
        </div>
      )}
      {list.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : list.isError ? (
        <Card>
          <ErrorState error={list.error} onRetry={list.refetch} />
        </Card>
      ) : list.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Building2}
            title={isTenant ? 'No home assigned yet' : 'No properties found'}
            text={
              isTenant
                ? 'When your landlord adds you to a property it will show up here.'
                : p.q || p.status
                  ? 'Try clearing your filters.'
                  : 'Add your first property to start collecting rent.'
            }
            action={
              user.role === 'landlord' &&
              !p.q && (
                <Button as={Link} to="/app/properties/new" icon={Plus}>
                  Add property
                </Button>
              )
            }
          />
        </Card>
      ) : isAdmin ? (
        <Card>
          <DataTable
            caption="Properties"
            rows={list.data.items}
            onRowClick={(r) => nav(`/app/properties/${r._id}`)}
            columns={[
              {
                key: 't',
                header: 'Property',
                render: (r) => (
                  <>
                    <p className="font-semibold text-slate-900">{r.title}</p>
                    <p className="text-xs text-slate-500">{r.address}</p>
                  </>
                ),
              },
              { key: 'l', header: 'Landlord', render: (r) => r.landlord?.name },
              { key: 'type', header: 'Type', render: (r) => titleCase(r.propertyType) },
              { key: 'rent', header: 'Rent', render: (r) => money(r.rentAmount) },
              { key: 's', header: 'Status', render: (r) => <StatusBadge map={PROPERTY_STATUS} value={r.status} /> },
            ]}
          />
          <Pagination meta={list.data.meta} onPage={(n) => set({ page: String(n) })} />
        </Card>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {list.data.items.map((r) => {
              const body = (
                <Card className="h-full overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
                  <PropertyThumb p={r} />
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-lg font-bold">{r.title}</h2>
                      <StatusBadge map={PROPERTY_STATUS} value={r.status} />
                    </div>
                    <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-500">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      {r.address}
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                      <p className="text-lg font-extrabold text-brand-700">
                        {money(r.rentAmount)}
                        <span className="text-xs font-medium text-slate-500"> /month</span>
                      </p>
                      <p className="flex items-center gap-3 text-sm text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <BedDouble className="h-4 w-4" aria-hidden />
                          {r.bedrooms}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Bath className="h-4 w-4" aria-hidden />
                          {r.bathrooms}
                        </span>
                      </p>
                    </div>
                    {isTenant && r.landlord && (
                      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your landlord</p>
                        <p className="font-semibold text-slate-900">{r.landlord.name}</p>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                          {r.landlord.phone && (
                            <a
                              href={`tel:${r.landlord.phone}`}
                              className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5" aria-hidden />
                              {r.landlord.phone}
                            </a>
                          )}
                          <a
                            href={`mailto:${r.landlord.email}`}
                            className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5" aria-hidden />
                            {r.landlord.email}
                          </a>
                        </div>
                      </div>
                    )}
                    {!isTenant && (
                      <p className="mt-3 text-xs text-slate-500">
                        {r.tenants?.length || 0} tenant{r.tenants?.length === 1 ? '' : 's'} · {titleCase(r.propertyType)}
                      </p>
                    )}
                    {isTenant && r.amenities?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {r.amenities.slice(0, 6).map((a) => (
                          <Badge key={a} tone="slate">
                            {a}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              );
              return isTenant ? (
                <div key={r._id}>{body}</div>
              ) : (
                <Link key={r._id} to={`/app/properties/${r._id}`} className="block rounded-2xl">
                  {body}
                </Link>
              );
            })}
          </div>
          <Card className="mt-5">
            <Pagination meta={list.data.meta} onPage={(n) => set({ page: String(n) })} />
          </Card>
        </>
      )}
    </>
  );
}
