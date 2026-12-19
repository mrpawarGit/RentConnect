import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, FileType2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage } from '../../api/errors';
import {
  Button,
  Card,
  DataTable,
  Dropdown,
  EmptyState,
  ErrorState,
  Field,
  Input,
  MenuItem,
  PageHeader,
  PageSpinner,
  Select,
  StatCard,
  Tabs,
} from '../../components/ui';
import { RentChart } from '../../components/charts';
import { downloadFile } from '../../lib/files';
import { dateShort, monthLabel, money, titleCase } from '../../lib/format';

const REPORTS = [
  ['rent', 'Rent collection'],
  ['overdue', 'Overdue'],
  ['occupancy', 'Occupancy'],
  ['maintenance', 'Maintenance'],
  ['payments', 'Payments'],
];
const MONEY = /(amount|invoiced|collected|outstanding|rent)$/i;
const DATE = /(date|at)$/i;

function cell(key, v) {
  if (v == null || v === '') return '—';
  if (key === 'month') return monthLabel(v);
  if (MONEY.test(key) && typeof v === 'number') return money(v);
  if (DATE.test(key) && typeof v === 'string' && v.length > 8) return dateShort(v);
  if (typeof v === 'string') return titleCase(v);
  return String(v);
}

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const [type, setType] = useState('rent');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [landlord, setLandlord] = useState('');
  const types = REPORTS.filter(([k]) => !(user.role === 'tenant' && k === 'occupancy'));
  const params = useMemo(
    () => ({
      ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }),
      ...(to && { to: new Date(`${to}T23:59:59`).toISOString() }),
      ...(landlord && user.role === 'admin' && { landlord }),
    }),
    [from, to, landlord, user.role]
  );
  const q = useQuery({
    queryKey: ['reports', type, params],
    queryFn: async () => (await api.get(`/reports/${type}`, { params })).data.data,
  });
  const landlords = useQuery({
    queryKey: ['users', 'landlords'],
    enabled: user.role === 'admin',
    queryFn: async () => (await api.get('/admin/users', { params: { role: 'landlord', limit: 100 } })).data.data,
  });
  const [busy, setBusy] = useState('');
  const exportAs = async (format) => {
    setBusy(format);
    try {
      await downloadFile(`/api/v1/reports/${type}?${new URLSearchParams({ ...params, format })}`, `${type}-report.${format}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy('');
    }
  };
  const cols = q.data?.rows?.[0] ? Object.keys(q.data.rows[0]).filter((k) => !['_id', '__v'].includes(k)) : [];
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={
          user.role === 'admin'
            ? 'Platform-wide reports.'
            : user.role === 'landlord'
              ? 'Reports for your properties.'
              : 'Your rent, payments and maintenance.'
        }
        actions={
          <Dropdown
            label="Export report"
            trigger={
              <span className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
                <Download className="h-4 w-4" aria-hidden />
                {busy ? 'Preparing…' : 'Export'}
              </span>
            }
          >
            <MenuItem icon={FileText} onClick={() => exportAs('csv')}>
              CSV
            </MenuItem>
            <MenuItem icon={FileSpreadsheet} onClick={() => exportAs('xlsx')}>
              Excel (.xlsx)
            </MenuItem>
            <MenuItem icon={FileType2} onClick={() => exportAs('pdf')}>
              PDF
            </MenuItem>
          </Dropdown>
        }
      />
      <div className="mb-5">
        <Tabs value={type} onChange={setType} tabs={types.map(([value, label]) => ({ value, label }))} />
      </div>
      <Card className="mb-6 p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} max={to || undefined} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} min={from || undefined} />
          </Field>
          {user.role === 'admin' && (
            <Field label="Landlord">
              <Select value={landlord} onChange={(e) => setLandlord(e.target.value)}>
                <option value="">All landlords</option>
                {landlords.data?.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {(from || to || landlord) && (
            <div className="flex items-end">
              <Button
                variant="ghost"
                onClick={() => {
                  setFrom('');
                  setTo('');
                  setLandlord('');
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>
      {q.isLoading ? (
        <PageSpinner />
      ) : q.isError ? (
        <Card>
          <ErrorState error={q.error} onRetry={q.refetch} />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(q.data.summary || {}).map(([k, v]) => (
              <StatCard key={k} label={k} value={v} />
            ))}
          </div>
          {type === 'rent' && q.data.rows.length > 0 && (
            <Card className="mb-6 p-5">
              <h2 className="mb-4 text-base font-bold">Invoiced vs collected</h2>
              <RentChart data={q.data.rows.map((r) => ({ ...r, invoicedAmount: r.invoiced }))} />
            </Card>
          )}
          <Card>
            {q.data.rows.length === 0 ? (
              <EmptyState title="No data for this report" text="Try widening the date range." />
            ) : (
              <DataTable
                caption={q.data.title}
                rowKey={(r) => JSON.stringify(r)}
                rows={q.data.rows}
                columns={cols.map((k) => ({
                  key: k,
                  header: titleCase(k.replace(/([A-Z])/g, ' $1')),
                  render: (r) => cell(k, r[k]),
                }))}
              />
            )}
          </Card>
        </>
      )}
    </>
  );
}
