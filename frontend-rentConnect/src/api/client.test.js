import axios from 'axios';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, refreshSession } from './client';
import { session } from '../lib/session';

const unauthorized = (config) =>
  Object.assign(new Error('401'), {
    isAxiosError: true,
    config,
    response: { status: 401, data: { code: 'TOKEN_EXPIRED' }, config, headers: {} },
  });
const okResp = (config, data = {}) => ({ status: 200, data, headers: {}, config, statusText: 'OK' });

let postSpy;
beforeEach(() => {
  session.setAccessToken('expired', { broadcast: false });
  session.setRefreshToken('refresh-1', false);
  api.defaults.adapter = async (config) => {
    const auth = config.headers.Authorization;
    if (auth === 'Bearer good') return okResp(config, { ok: true });
    throw unauthorized(config);
  };
});
afterEach(() => vi.restoreAllMocks());

describe('token refresh', () => {
  test('3 parallel 401s trigger exactly ONE refresh; every request is retried and succeeds', async () => {
    postSpy = vi.spyOn(axios, 'post').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { data: { data: { accessToken: 'good', refreshToken: 'refresh-2' } } };
    });
    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(results.every((r) => r.data.ok)).toBe(true);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy.mock.calls[0][1]).toEqual({ refreshToken: 'refresh-1' });
    expect(session.getAccessToken()).toBe('good');
    expect(session.getRefreshToken()).toBe('refresh-2'); // rotated token persisted
  });

  test('a refresh failure (401) clears the session and announces an "expired" logout', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(Object.assign(new Error('401'), { response: { status: 401 } }));
    const events = [];
    const off = session.subscribe((e, p) => events.push([e, p?.reason]));
    await expect(api.get('/x')).rejects.toBeTruthy();
    off();
    expect(events).toContainEqual(['logout', 'expired']);
    expect(session.getAccessToken()).toBeNull();
    expect(session.getRefreshToken()).toBeNull();
  });

  test('no refresh token at all => logout, no network call', async () => {
    sessionStorage.clear();
    localStorage.clear();
    const post = vi.spyOn(axios, 'post');
    const events = [];
    const off = session.subscribe((e) => events.push(e));
    await expect(api.get('/x')).rejects.toBeTruthy();
    off();
    expect(post).not.toHaveBeenCalled();
    expect(events).toContain('logout');
  });

  test('if another tab already refreshed, this tab reuses the new token instead of burning the single-use refresh token', async () => {
    const post = vi.spyOn(axios, 'post');
    let first = true;
    api.defaults.adapter = async (config) => {
      if (config.headers.Authorization === 'Bearer good') return okResp(config, { ok: true });
      if (first) {
        first = false;
        session.setAccessToken('good', { broadcast: false });
      } // "other tab" refreshed while we were in flight
      throw unauthorized(config);
    };
    const r = await api.get('/x');
    expect(r.data.ok).toBe(true);
    expect(post).not.toHaveBeenCalled();
  });

  test('login/register/refresh endpoints never trigger the refresh flow', async () => {
    const post = vi.spyOn(axios, 'post');
    api.defaults.adapter = async (config) => {
      throw unauthorized(config);
    };
    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });

  test('refreshSession shares one in-flight promise', async () => {
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'good', refreshToken: 'r9' } } });
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(a).toBe('good');
    expect(b).toBe('good');
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  test('PASSWORD_CHANGE_REQUIRED 403 is announced to the app', async () => {
    api.defaults.adapter = async (config) => {
      throw Object.assign(new Error('403'), {
        isAxiosError: true,
        config,
        response: { status: 403, data: { code: 'PASSWORD_CHANGE_REQUIRED' }, config, headers: {} },
      });
    };
    const events = [];
    const off = session.subscribe((e) => events.push(e));
    await expect(api.get('/x')).rejects.toBeTruthy();
    off();
    expect(events).toContain('password-required');
  });
});

describe('session storage', () => {
  test('access token is memory-only; refresh token goes to sessionStorage unless "remember me"', () => {
    session.setTokens({ accessToken: 'A', refreshToken: 'R' }, false);
    expect(sessionStorage.getItem('rc.refresh')).toBe('R');
    expect(localStorage.getItem('rc.refresh')).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('"A"');
    session.setTokens({ accessToken: 'A2', refreshToken: 'R2' }, true);
    expect(localStorage.getItem('rc.refresh')).toBe('R2');
    expect(sessionStorage.getItem('rc.refresh')).toBeNull();
    session.setTokens({ accessToken: 'A3', refreshToken: 'R3' }); // rotation keeps the storage choice
    expect(localStorage.getItem('rc.refresh')).toBe('R3');
  });
});
