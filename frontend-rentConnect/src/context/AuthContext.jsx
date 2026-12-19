import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshSession } from '../api/client';
import { session } from '../lib/session';
import { ROLES } from '../lib/constants';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [state, setState] = useState({ status: 'loading', user: null, notice: null });
  const booted = useRef(false);

  const setGuest = useCallback(
    (notice = null) => {
      qc.clear();
      setState({ status: 'guest', user: null, notice });
    },
    [qc]
  );

  // restore the session on page load (refresh token -> new access token -> /auth/me)
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    (async () => {
      if (!session.getRefreshToken()) return setGuest();
      try {
        await refreshSession();
        const { data } = await api.get('/auth/me');
        setState({ status: 'authed', user: data.data.user, notice: null });
      } catch {
        session.clear({ broadcast: false });
        setGuest();
      }
    })();
  }, [setGuest]);

  useEffect(
    () =>
      session.subscribe((event, payload) => {
        if (event === 'logout') {
          const reason = payload?.reason;
          setGuest(
            reason === 'expired'
              ? 'Your session expired. Please sign in again.'
              : reason === 'inactive'
                ? 'Your account is not active. Please contact support.'
                : null
          );
        }
        if (event === 'password-required')
          setState((s) => (s.user ? { ...s, user: { ...s.user, mustChangePassword: true } } : s));
      }),
    [setGuest]
  );

  const login = useCallback(async ({ email, password, remember = false, expectedRole }) => {
    const { data } = await api.post('/auth/login', { email, password });
    const d = data.data;
    if (expectedRole && d.user.role !== expectedRole) {
      // wrong portal: end the session we just created so no tokens linger
      try {
        await api.post('/auth/logout', { refreshToken: d.refreshToken });
      } catch {
        /* best effort */
      }
      const e = new Error(
        `This is a ${ROLES[d.user.role].toLowerCase()} account. Please choose “${ROLES[d.user.role]}” above to sign in.`
      );
      e.roleMismatch = true;
      throw e;
    }
    session.setTokens(d, remember);
    setState({
      status: 'authed',
      user: { ...d.user, mustChangePassword: d.mustChangePassword ?? d.user.mustChangePassword },
      notice: null,
    });
    return d.user;
  }, []);

  const registerTenant = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    const d = data.data;
    session.setTokens(d, false);
    setState({ status: 'authed', user: d.user, notice: null });
    return d.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = session.getRefreshToken();
    try {
      if (refreshToken) await api.post('/auth/logout', { refreshToken });
    } catch {
      /* ignore */
    }
    session.clear();
    setGuest();
  }, [setGuest]);

  const changePassword = useCallback(async (payload) => {
    const { data } = await api.post('/auth/change-password', payload);
    const d = data.data;
    session.setTokens(d, session.isRemembered());
    setState((s) => ({ ...s, user: d.user }));
    return d.user;
  }, []);

  const logoutAll = useCallback(async () => {
    await api.post('/auth/logout-all');
    session.clear();
    setGuest('You were signed out of all devices.');
  }, [setGuest]);

  const updateUser = useCallback((user) => setState((s) => ({ ...s, user: { ...s.user, ...user } })), []);

  const value = useMemo(
    () => ({ ...state, login, registerTenant, logout, logoutAll, changePassword, updateUser }),
    [state, login, registerTenant, logout, logoutAll, changePassword, updateUser]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
