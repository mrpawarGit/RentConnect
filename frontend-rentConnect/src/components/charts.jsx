import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, monthLabel, money } from '../lib/format';

const axis = { fontSize: 12, fill: '#64748b' };

export function RentChart({ data = [], height = 280 }) {
  const rows = data.map((r) => ({ ...r, label: monthLabel(r.month) }));
  return (
    <div role="img" aria-label="Bar chart of rent invoiced versus collected per month" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
          <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} width={52} />
          <Tooltip
            formatter={(v) => money(v)}
            cursor={{ fill: '#f1f5f9' }}
            contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgb(15 23 42 / .08)' }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="invoicedAmount" name="Invoiced" fill="#c7d2fe" radius={[6, 6, 0, 0]} />
          <Bar dataKey="collected" name="Collected" fill="#4f46e5" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LineSeries({ data = [], xKey, yKey, name, height = 240, color = '#10b981' }) {
  const rows = data.map((r) => ({ ...r, label: monthLabel(r[xKey]) }));
  return (
    <div role="img" aria-label={`Line chart of ${name}`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
          <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0' }} />
          <Line type="monotone" dataKey={yKey} name={name} stroke={color} strokeWidth={3} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
