import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { GuestOnly, RequireAuth, RequireRole, Splash } from './components/layout/guards';
import { PageSpinner } from './components/ui';
import { useAuth } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';

const L = (f) => lazy(f);
const Landing = L(() => import('./pages/public/Landing'));
const Login = L(() => import('./pages/public/Login'));
const Register = L(() => import('./pages/public/Register'));
const ForgotPassword = L(() => import('./pages/public/ForgotPassword'));
const ResetPassword = L(() => import('./pages/public/ResetPassword'));
const ForcePassword = L(() => import('./pages/public/ForcePassword'));
const NotFound = L(() => import('./pages/public/NotFound'));

const AdminDashboard = L(() => import('./pages/admin/AdminDashboard'));
const LandlordDashboard = L(() => import('./pages/landlord/LandlordDashboard'));
const TenantDashboard = L(() => import('./pages/tenant/TenantDashboard'));
const Users = L(() => import('./pages/admin/Users'));
const UserDetail = L(() => import('./pages/admin/UserDetail'));
const OwnerRequests = L(() => import('./pages/admin/OwnerRequests'));
const AuditLogs = L(() => import('./pages/admin/AuditLogs'));
const Properties = L(() => import('./pages/shared/Properties'));
const PropertyDetail = L(() => import('./pages/shared/PropertyDetail'));
const PropertyForm = L(() => import('./pages/landlord/PropertyForm'));
const Tenants = L(() => import('./pages/landlord/Tenants'));
const TenantDetailPage = L(() => import('./pages/landlord/TenantDetail'));
const Invoices = L(() => import('./pages/shared/Invoices'));
const InvoiceForm = L(() => import('./pages/landlord/InvoiceForm'));
const InvoiceDetail = L(() => import('./pages/shared/InvoiceDetail'));
const Payments = L(() => import('./pages/shared/Payments'));
const Maintenance = L(() => import('./pages/shared/Maintenance'));
const MaintenanceNew = L(() => import('./pages/tenant/MaintenanceNew'));
const MaintenanceDetail = L(() => import('./pages/shared/MaintenanceDetail'));
const Chat = L(() => import('./pages/shared/Chat'));
const Reports = L(() => import('./pages/shared/Reports'));
const Notifications = L(() => import('./pages/shared/Notifications'));
const Profile = L(() => import('./pages/shared/Profile'));

function Home() {
  const { user } = useAuth();
  return user.role === 'admin' ? <AdminDashboard /> : user.role === 'landlord' ? <LandlordDashboard /> : <TenantDashboard />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route element={<RequireAuth />}>
            <Route path="/change-password-required" element={<ForcePassword />} />
            <Route path="/app" element={<AppShell />}>
              <Route
                element={
                  <Suspense fallback={<PageSpinner />}>
                    <Outlet />
                  </Suspense>
                }
              >
                <Route index element={<Home />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="profile" element={<Profile />} />
                <Route path="invoices" element={<Invoices />} />
                <Route path="invoices/:id" element={<InvoiceDetail />} />
                <Route path="payments" element={<Payments />} />
                <Route path="maintenance" element={<Maintenance />} />
                <Route path="maintenance/:id" element={<MaintenanceDetail />} />
                <Route path="properties" element={<Properties />} />
                <Route path="reports" element={<Reports />} />

                <Route element={<RequireRole roles={['landlord']} />}>
                  <Route path="properties/new" element={<PropertyForm />} />
                  <Route path="properties/:id/edit" element={<PropertyForm />} />
                  <Route path="invoices/new" element={<InvoiceForm />} />
                </Route>
                <Route element={<RequireRole roles={['landlord', 'admin']} />}>
                  <Route path="properties/:id" element={<PropertyDetail />} />
                  <Route path="tenants" element={<Tenants />} />
                  <Route path="tenants/:id" element={<TenantDetailPage />} />
                </Route>
                <Route element={<RequireRole roles={['tenant']} />}>
                  <Route path="maintenance/new" element={<MaintenanceNew />} />
                </Route>
                <Route element={<RequireRole roles={['landlord', 'tenant']} />}>
                  <Route path="chat" element={<Chat />} />
                </Route>
                <Route element={<RequireRole roles={['admin']} />}>
                  <Route path="users" element={<Users />} />
                  <Route path="users/:id" element={<UserDetail />} />
                  <Route path="owner-requests" element={<OwnerRequests />} />
                  <Route path="audit-logs" element={<AuditLogs />} />
                </Route>
                <Route path="*" element={<NotFound inApp />} />
              </Route>
            </Route>
          </Route>
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
