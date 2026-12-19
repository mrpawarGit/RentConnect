import { Link } from 'react-router-dom';
import { Skeleton, Card } from '../../components/ui';

/** Skeleton grid shown while a dashboard loads */
export function DashSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
export const SectionCard = ({ title, action, children, className }) => (
  <Card className={className}>
    <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-5">
      <h2 className="text-base font-bold text-slate-900">{title}</h2>
      {action}
    </div>
    <div className="p-5 pt-3">{children}</div>
  </Card>
);
export const ViewAll = ({ to, children = 'View all' }) => (
  <Link to={to} className="text-sm font-semibold text-brand-600 hover:underline">
    {children}
  </Link>
);
export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
