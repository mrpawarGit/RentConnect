// Runs only against a live backend:  RC_INTEGRATION=1 npx vitest run src/test/real.integration.test.js
import axios from 'axios';
import { describe, expect, test } from 'vitest';
import { api } from '../api/client';
import { session } from '../lib/session';

const run = process.env.RC_INTEGRATION ? describe : describe.skip;
const BASE = process.env.VITE_API_URL || 'http://localhost:5000/api/v1';

run('against the real backend', () => {
  test('parallel expired-token requests refresh once; the rotated chain stays valid (no reuse-detection logout)', async () => {
    const login = (await axios.post(`${BASE}/auth/login`, { email: 'tina@example.com', password: 'Tenant2026' })).data.data;
    session.setTokens(login, false);
    session.setAccessToken('garbage.expired.token', { broadcast: false }); // force 401s
    let refreshCalls = 0;
    const spy = axios.post;
    axios.post = (...a) => {
      if (String(a[0]).endsWith('/auth/refresh')) refreshCalls += 1;
      return spy.apply(axios, a);
    };
    try {
      const rs = await Promise.all([
        api.get('/auth/me'),
        api.get('/notifications/unread-count'),
        api.get('/invoices'),
        api.get('/dashboard/tenant'),
      ]);
      expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      expect(refreshCalls).toBe(1);
      // the NEW refresh token must still work (it would be revoked if the server had seen token reuse)
      const again = (await axios.post(`${BASE}/auth/refresh`, { refreshToken: session.getRefreshToken() })).data.data;
      expect(again.accessToken).toBeTruthy();
      // and the OLD one is dead (rotation)
      await expect(axios.post(`${BASE}/auth/refresh`, { refreshToken: login.refreshToken })).rejects.toMatchObject({
        response: { status: 401 },
      });
    } finally {
      axios.post = spy;
    }
  });
});
