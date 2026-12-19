import { describe, expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { api } from '../api/client';
import { fakeHttp, fail, ok, renderWithProviders } from '../test/utils';
import Login from './public/Login';
import Register from './public/Register';
import { GuestOnly, RequireAuth, RequireRole } from '../components/layout/guards';
import { useAuth } from '../context/AuthContext';

const USER = (role) => ({
  id: 'u1',
  name: 'Test User',
  email: 't@example.com',
  role,
  status: 'active',
  mustChangePassword: false,
});
const loginOk = (role, extra = {}) =>
  ok({ user: USER(role), accessToken: 'AT', refreshToken: 'RT', mustChangePassword: false, ...extra });

function Probe() {
  const { user, status } = useAuth();
  return (
    <p>
      probe:{status}:{user?.role}
    </p>
  );
}

describe('Login page', () => {
  test('role portal selector is present and defaults to tenant; admin portal hides sign-up', async () => {
    fakeHttp(api, () => fail(401, 'x'));
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
      </Routes>,
      { route: '/login' }
    );
    const radios = await screen.findAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual(['Tenant', 'Property owner', 'Admin']);
    expect(screen.getByRole('button', { name: /sign in as tenant/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register?role=tenant');
    await userEvent.click(radios[1]);
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register?role=owner');
    await userEvent.click(radios[2]);
    expect(screen.queryByRole('link', { name: /create an account/i })).not.toBeInTheDocument();
  });

  test('validates before calling the API', async () => {
    const calls = fakeHttp(api, () => fail(401, 'x'));
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
      </Routes>,
      { route: '/login' }
    );
    await userEvent.click(await screen.findByRole('button', { name: /sign in as tenant/i }));
    expect(await screen.findByText('Enter your email')).toBeInTheDocument();
    expect(calls.filter((c) => c.url === '/auth/login')).toHaveLength(0);
  });

  test('signing in with the WRONG portal is refused and the fresh session is revoked', async () => {
    const calls = fakeHttp(api, ({ url }) => (url === '/auth/login' ? loginOk('landlord') : ok({})));
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
        <Route path="/app" element={<p>APP</p>} />
      </Routes>,
      { route: '/login' }
    );
    await userEvent.type(await screen.findByLabelText('Email'), 'T@Example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'whatever1');
    await userEvent.click(screen.getByRole('button', { name: /sign in as tenant/i }));
    expect(await screen.findByText(/property owner account/i)).toBeInTheDocument();
    expect(screen.queryByText('APP')).not.toBeInTheDocument();
    expect(calls.find((c) => c.url === '/auth/login').body.email).toBe('t@example.com'); // lower-cased
    expect(calls.some((c) => c.url === '/auth/logout' && c.body.refreshToken === 'RT')).toBe(true);
    expect(sessionStorage.getItem('rc.refresh')).toBeNull();
  });

  test('correct portal signs in and redirects to /app; server errors are shown', async () => {
    let mode = 'bad';
    fakeHttp(api, ({ url }) =>
      url === '/auth/login' ? (mode === 'bad' ? fail(401, 'Invalid credentials') : loginOk('tenant')) : ok({})
    );
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
        <Route path="/app" element={<p>APP HOME</p>} />
      </Routes>,
      { route: '/login' }
    );
    await userEvent.type(await screen.findByLabelText('Email'), 't@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: /sign in as tenant/i }));
    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    mode = 'good';
    await userEvent.click(screen.getByRole('button', { name: /sign in as tenant/i }));
    expect(await screen.findByText('APP HOME')).toBeInTheDocument();
    expect(sessionStorage.getItem('rc.refresh')).toBe('RT');
  });

  test('accounts flagged mustChangePassword are sent to the forced screen', async () => {
    fakeHttp(api, ({ url }) =>
      url === '/auth/login'
        ? loginOk('landlord', { mustChangePassword: true, user: { ...USER('landlord'), mustChangePassword: true } })
        : ok({})
    );
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/change-password-required" element={<p>FORCED CHANGE</p>} />
          <Route path="/app" element={<p>APP</p>} />
        </Route>
      </Routes>,
      { route: '/login?role=owner' }
    );
    await userEvent.type(await screen.findByLabelText('Email'), 'o@example.com');
    await userEvent.type(screen.getByLabelText('Password'), '123456');
    await userEvent.click(screen.getByRole('button', { name: /sign in as property owner/i }));
    expect(await screen.findByText('FORCED CHANGE')).toBeInTheDocument();
  });
});

describe('Register page', () => {
  test('tenant form has NO role field and sends only allowed fields', async () => {
    const calls = fakeHttp(api, ({ url }) =>
      url === '/auth/register' ? ok({ user: USER('tenant'), accessToken: 'AT', refreshToken: 'RT' }) : ok({})
    );
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/register" element={<Register />} />
        </Route>
        <Route path="/app" element={<p>WELCOME</p>} />
      </Routes>,
      { route: '/register?role=tenant' }
    );
    expect(await screen.findByRole('button', { name: /create tenant account/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/full name/i), 'Tina Tenant');
    await userEvent.type(screen.getByLabelText(/^email/i), 'Tina@Example.com');
    await userEvent.type(screen.getAllByLabelText(/^password/i)[0], 'Passw0rdOk');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'Passw0rdOk');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: /create tenant account/i }));
    expect(await screen.findByText('WELCOME')).toBeInTheDocument();
    const body = calls.find((c) => c.url === '/auth/register').body;
    expect(body).toEqual({ name: 'Tina Tenant', email: 'tina@example.com', password: 'Passw0rdOk' });
    expect(body.role).toBeUndefined();
  });

  test('weak or mismatching passwords are blocked client-side', async () => {
    const calls = fakeHttp(api, () => ok({}));
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<Register />} />
      </Routes>,
      { route: '/register' }
    );
    await userEvent.type(await screen.findByLabelText(/full name/i), 'Tina');
    await userEvent.type(screen.getByLabelText(/^email/i), 't@example.com');
    await userEvent.type(screen.getAllByLabelText(/^password/i)[0], 'short');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'different1');
    await userEvent.click(screen.getByRole('button', { name: /create tenant account/i }));
    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument();
    expect(calls.filter((c) => c.url === '/auth/register')).toHaveLength(0);
  });

  test('owner option is an access REQUEST (public endpoint), never a real signup', async () => {
    const calls = fakeHttp(api, () => ({ status: 201, data: { success: true, message: 'received', data: {} } }));
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<Register />} />
      </Routes>,
      { route: '/register?role=owner' }
    );
    expect(await screen.findByRole('button', { name: /request owner account/i })).toBeInTheDocument();
    expect(screen.queryAllByLabelText(/^password/i)).toHaveLength(0);
    await userEvent.type(screen.getByLabelText(/full name/i), 'Olivia Owner');
    await userEvent.type(screen.getByLabelText(/^email/i), 'Olivia@Example.com');
    await userEvent.click(screen.getByRole('button', { name: /request owner account/i }));
    expect(await screen.findByText(/request received/i)).toBeInTheDocument();
    const c = calls.find((x) => x.url === '/auth/owner-requests');
    expect(c.body.email).toBe('olivia@example.com');
    expect(calls.some((x) => x.url === '/auth/register')).toBe(false);
  });
});

describe('route guards', () => {
  const boot = (role, route) => {
    sessionStorage.setItem('rc.refresh', 'RT');
    fakeHttp(api, ({ url }) => (url === '/auth/me' ? ok({ user: USER(role) }) : ok({})));
    // refresh goes through axios.post, which the fake adapter does not cover; use the real axios default adapter mock
    return renderWithProviders(
      <Routes>
        <Route path="/login" element={<p>LOGIN PAGE</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<Probe />} />
          <Route element={<RequireRole roles={['admin']} />}>
            <Route path="/app/users" element={<p>ADMIN ONLY</p>} />
          </Route>
        </Route>
      </Routes>,
      { route }
    );
  };

  test('guests are redirected to /login', async () => {
    fakeHttp(api, () => ok({}));
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<p>LOGIN PAGE</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<p>SECRET</p>} />
        </Route>
      </Routes>,
      { route: '/app' }
    );
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
    expect(screen.queryByText('SECRET')).not.toBeInTheDocument();
  });

  test('a tenant opening an admin route sees a "no access" page, not the content', async () => {
    const axios = (await import('axios')).default;
    const { vi } = await import('vitest');
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'AT', refreshToken: 'RT2' } } });
    boot('tenant', '/app/users');
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument();
    expect(screen.queryByText('ADMIN ONLY')).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  test('an admin can open the admin route', async () => {
    const axios = (await import('axios')).default;
    const { vi } = await import('vitest');
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'AT', refreshToken: 'RT2' } } });
    boot('admin', '/app/users');
    await waitFor(() => expect(screen.getByText('ADMIN ONLY')).toBeInTheDocument());
    vi.restoreAllMocks();
  });
});
