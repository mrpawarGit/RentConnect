/**
 * Session store.
 *  - access token: memory only (never persisted)
 *  - refresh token: sessionStorage by default, localStorage when "Remember me" is ticked
 *    (trade-off documented in the README: localStorage is shared across tabs but readable by XSS)
 *  - tabs stay in sync through a BroadcastChannel (access token + logout events)
 */
const KEY = 'rc.refresh';
let accessToken = null;
const listeners = new Set();
let channel = null;

try {
  channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rentconnect-session') : null;
} catch {
  channel = null;
}

const emit = (event, payload) => listeners.forEach((l) => l(event, payload));

export const session = {
  getAccessToken: () => accessToken,
  setAccessToken(t, { broadcast = true } = {}) {
    accessToken = t;
    if (broadcast && channel) channel.postMessage({ type: 'access', token: t });
  },
  getRefreshToken() {
    // always read storage: another tab may have rotated it
    return localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || null;
  },
  setRefreshToken(token, remember) {
    const useLocal = remember ?? Boolean(localStorage.getItem(KEY));
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    (useLocal ? localStorage : sessionStorage).setItem(KEY, token);
  },
  isRemembered: () => Boolean(localStorage.getItem(KEY)),
  setTokens({ accessToken: a, refreshToken: r }, remember) {
    this.setAccessToken(a);
    if (r) this.setRefreshToken(r, remember);
  },
  clear({ broadcast = true } = {}) {
    accessToken = null;
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    if (broadcast && channel) channel.postMessage({ type: 'logout' });
  },
  /** events: 'logout' ({reason}), 'password-required', 'tokens' */
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit,
};

if (channel) {
  channel.onmessage = (e) => {
    if (e.data?.type === 'access') accessToken = e.data.token;
    if (e.data?.type === 'logout') {
      accessToken = null;
      emit('logout', { reason: 'other-tab' });
    }
  };
}
