import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Logo, Spinner } from '../ui';
import { Link } from 'react-router-dom';

export function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-white">
      <div className="flex flex-col items-center gap-4">
        <Logo size="lg" />
        <Spinner className="h-6 w-6" />
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { status, user } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <Splash />;
  if (status === 'guest') return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (user.mustChangePassword && loc.pathname !== '/change-password-required')
    return <Navigate to="/change-password-required" replace />;
  if (!user.mustChangePassword && loc.pathname === '/change-password-required') return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status, user } = useAuth();
  if (status === 'loading') return <Splash />;
  if (status === 'authed') return <Navigate to={user.mustChangePassword ? '/change-password-required' : '/app'} replace />;
  return <Outlet />;
}

export function RequireRole({ roles }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) {
    return (
      <div className="card mx-auto mt-10 flex max-w-md flex-col items-center p-10 text-center">
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <ShieldAlert className="h-7 w-7" />
        </span>
        <h1 className="text-xl font-bold">You don't have access to this page</h1>
        <p className="mt-1 text-sm text-slate-500">This area is only available to {roles.join(' / ')} accounts.</p>
        <Button as={Link} to="/app" className="mt-6">
          Back to dashboard
        </Button>
      </div>
    );
  }
  return <Outlet />;
}
