import axios from 'axios';
import { session } from '../lib/session';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export const FILE_ORIGIN = import.meta.env.VITE_SOCKET_URL || new URL(API_URL, 'http://localhost').origin;

export const api = axios.create({ baseURL: API_URL, timeout: 20000 });

// Endpoints that must never trigger the refresh flow
const NO_REFRESH = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/owner-requests',
];
const skipRefresh = (url = '') => NO_REFRESH.some((p) => url.startsWith(p));

api.interceptors.request.use((config) => {
  const t = session.getAccessToken();
  if (t && !config.headers.Authorization) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

let refreshPromise = null;

/**
 * Refresh the access token exactly once, no matter how many requests failed together.
 * Refresh tokens are single-use on the server (rotation + reuse detection), so a second parallel
 * refresh would look like token theft and kill the session. We therefore:
 *   1. share one in-flight promise inside this tab,
 *   2. take a cross-tab Web Lock, and skip the call if another tab already refreshed meanwhile.
 */
export function refreshSession(failedAccessToken) {
  if (refreshPromise) return refreshPromise;
  const run = async () => {
    if (failedAccessToken !== undefined && session.getAccessToken() && session.getAccessToken() !== failedAccessToken)
      return session.getAccessToken(); // another tab won
    const refreshToken = session.getRefreshToken();
    if (!refreshToken) throw new Error('NO_REFRESH_TOKEN');
    const res = await axios.post(`${API_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 });
    const d = res.data.data;
    session.setTokens({ accessToken: d.accessToken, refreshToken: d.refreshToken });
    session.emit('tokens', d);
    return d.accessToken;
  };
  const withLock = typeof navigator !== 'undefined' && navigator.locks ? () => navigator.locks.request('rc-refresh', run) : run;
  refreshPromise = withLock().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const { response, config } = error;
    if (!response || !config) throw error;

    if (response.status === 403 && response.data?.code === 'PASSWORD_CHANGE_REQUIRED') session.emit('password-required');

    if (response.status === 401 && !config._retry && !skipRefresh(config.url)) {
      config._retry = true;
      const sent = (config.headers?.Authorization || '').replace('Bearer ', '') || null;
      try {
        const token = await refreshSession(sent ?? undefined);
        config.headers.Authorization = `Bearer ${token}`;
        return api(config);
      } catch (e) {
        if (e?.response?.status === 401 || e?.message === 'NO_REFRESH_TOKEN') {
          session.clear();
          session.emit('logout', { reason: 'expired' });
        }
        throw error;
      }
    }
    throw error;
  }
);

/** GET a private file (needs the Authorization header) as a Blob. */
export async function fetchBlob(url) {
  const absolute = /^https?:\/\//.test(url) ? url : `${FILE_ORIGIN}${url}`;
  const res = await api.get(absolute, { responseType: 'blob', baseURL: undefined });
  return { blob: res.data, headers: res.headers };
}

/** Public (unauthenticated) image path -> absolute URL. */
export const publicUrl = (p) => (!p ? '' : /^https?:\/\//.test(p) ? p : `${FILE_ORIGIN}${p}`);
