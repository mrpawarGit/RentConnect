import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';

/** Fake HTTP layer: handlers is a function (config) => { status, data } | throws */
export function fakeHttp(api, handler) {
  const calls = [];
  api.defaults.adapter = async (config) => {
    const url = config.url.replace(/^https?:\/\/[^/]+/, '');
    const body = typeof config.data === 'string' ? JSON.parse(config.data || 'null') : config.data;
    calls.push({ method: config.method, url, body, headers: config.headers });
    const { status = 200, data = {} } = (await handler({ method: config.method, url, body, headers: config.headers })) || {};
    if (status >= 400) {
      const err = new Error(`Request failed with status code ${status}`);
      err.isAxiosError = true;
      err.config = config;
      err.response = { status, data, config, headers: {} };
      throw err;
    }
    return { status, data, headers: {}, config, statusText: 'OK' };
  };
  return calls;
}
export const ok = (data, meta) => ({ status: 200, data: { success: true, message: 'ok', data, ...(meta ? { meta } : {}) } });
export const fail = (status, message, extra = {}) => ({ status, data: { success: false, message, errors: [], ...extra } });

export function renderWithProviders(ui, { route = '/' } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
