import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { FILE_ORIGIN, refreshSession } from '../api/client';
import { session } from '../lib/session';

const SocketCtx = createContext({
  socket: null,
  connected: false,
  presence: {},
  typing: {},
  emitAck: async () => ({ ok: false }),
});
export const useSocket = () => useContext(SocketCtx);

/** Merge a server message into a cached, oldest->newest list: dedupe by _id, reconcile optimistic copies by clientMessageId. */
export function mergeMessage(list, msg) {
  if (!list) return list;
  if (list.some((m) => m._id === msg._id)) return list.map((m) => (m._id === msg._id ? { ...m, ...msg } : m));
  const i = msg.clientMessageId ? list.findIndex((m) => m.clientMessageId === msg.clientMessageId) : -1;
  if (i >= 0) return list.map((m, idx) => (idx === i ? msg : m));
  return [...list, msg];
}

export function SocketProvider({ children }) {
  const { status, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState({});
  const [typing, setTyping] = useState({});
  const socketRef = useRef(null);
  const typingTimers = useRef({});
  const wasConnected = useRef(false);

  const enabled = status === 'authed' && user && !user.mustChangePassword;
  const userId = user?.id;
  const role = user?.role;

  useEffect(() => {
    if (!enabled) return undefined;
    const socket = io(FILE_ORIGIN, {
      path: '/socket.io',
      auth: (cb) => cb({ token: session.getAccessToken() }),
      transports: ['websocket'],
      reconnectionDelayMax: 8000,
    });
    socketRef.current = socket;
    let triedRefresh = false;

    const patchMessages = (threadId, fn) => qc.setQueryData(['chat', 'messages', threadId], (old) => (old ? fn(old) : old));

    socket.on('connect', () => {
      setConnected(true);
      triedRefresh = false;
      if (wasConnected.current) {
        // we may have missed events while offline
        qc.invalidateQueries({ queryKey: ['chat'] });
        qc.invalidateQueries({ queryKey: ['notifications'] });
      }
      wasConnected.current = true;
      if (role !== 'admin') socket.emit('presence:query', {}, (r) => r?.ok && setPresence((p) => ({ ...p, ...r.presence })));
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', async (err) => {
      setConnected(false);
      if (err?.message === 'Unauthorized' && !triedRefresh) {
        triedRefresh = true;
        try {
          await refreshSession(session.getAccessToken() || undefined);
          socket.connect();
        } catch {
          /* the API client will log the user out */
        }
      }
    });

    socket.on('notification:new', (n) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      // no pop-up for chat messages while the person is already in Messages (they see them arrive)
      if (!(n.type === 'new_message' && window.location.pathname.startsWith('/app/chat'))) toast.info(n.message, n.title);
    });
    socket.on('notification:count', ({ unread }) => qc.setQueryData(['notifications', 'unread'], { unread }));
    socket.on('notification:read', () => qc.invalidateQueries({ queryKey: ['notifications'] }));

    socket.on('message:new', (m) => {
      const threadId = String(m.thread);
      patchMessages(threadId, (old) => mergeMessage(old, m));
      qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
      qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
    });
    socket.on('message:delivered', ({ _id, threadId, deliveredAt }) =>
      patchMessages(String(threadId), (old) => old.map((m) => (m._id === _id ? { ...m, deliveredAt } : m)))
    );
    socket.on('message:read', ({ _id, threadId, readAt }) =>
      patchMessages(String(threadId), (old) =>
        old.map((m) => (m._id === _id ? { ...m, readAt, deliveredAt: m.deliveredAt || readAt } : m))
      )
    );
    socket.on('message:read:bulk', ({ threadId, readAt, readerId }) => {
      patchMessages(String(threadId), (old) =>
        old.map((m) =>
          String(m.from?._id || m.from) !== String(readerId) && !m.readAt
            ? { ...m, readAt, deliveredAt: m.deliveredAt || readAt }
            : m
        )
      );
      qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
      qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
    });

    socket.on('typing', ({ threadId, userId: uid, isTyping }) => {
      if (uid === userId) return;
      clearTimeout(typingTimers.current[threadId]);
      setTyping((t) => ({ ...t, [threadId]: isTyping }));
      if (isTyping) typingTimers.current[threadId] = setTimeout(() => setTyping((t) => ({ ...t, [threadId]: false })), 5000);
    });
    const onPresence = ({ userId: uid, online }) => setPresence((p) => ({ ...p, [uid]: online }));
    socket.on('presence:update', onPresence);

    return () => {
      Object.values(typingTimers.current).forEach(clearTimeout);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      wasConnected.current = false;
      setConnected(false);
    };
  }, [enabled, userId, role, qc, toast]);

  const emitAck = useCallback(
    (event, payload) =>
      new Promise((resolve) => {
        const s = socketRef.current;
        if (!s || !s.connected) return resolve({ ok: false, error: 'You are offline. Reconnecting…' });
        s.timeout(8000).emit(event, payload, (err, res) =>
          resolve(err ? { ok: false, error: 'The server did not respond in time' } : res)
        );
        return undefined;
      }),
    []
  );
  const emit = useCallback((event, payload) => socketRef.current?.emit(event, payload), []);

  const value = useMemo(
    () => ({ socket: socketRef.current, connected, presence, typing, emitAck, emit }),
    [connected, presence, typing, emitAck, emit]
  );
  return <SocketCtx.Provider value={value}>{children}</SocketCtx.Provider>;
}
