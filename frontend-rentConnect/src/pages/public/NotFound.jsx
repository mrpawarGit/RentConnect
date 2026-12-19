import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../../components/ui';

export default function NotFound({ inApp = false }) {
  return (
    <div className={inApp ? 'grid place-items-center py-20' : 'grid min-h-screen place-items-center bg-slate-50 p-6'}>
      <div className="text-center">
        <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <Compass className="h-8 w-8" />
        </span>
        <p className="text-sm font-semibold text-brand-600">404</p>
        <h1 className="mt-1 text-3xl font-extrabold">Page not found</h1>
        <p className="mt-2 text-slate-500">The page you're looking for doesn't exist or has moved.</p>
        <Button as={Link} to={inApp ? '/app' : '/'} className="mt-6">
          {inApp ? 'Back to dashboard' : 'Back to home'}
        </Button>
      </div>
    </div>
  );
}
