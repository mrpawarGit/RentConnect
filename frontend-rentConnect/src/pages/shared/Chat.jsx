import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  FileText,
  MessageCirclePlus,
  MessagesSquare,
  Paperclip,
  Send,
  X,
  AlertCircle,
} from 'lucide-react';
import { isSameDay } from 'date-fns';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, normalizeApiError } from '../../api/errors';
import { Alert, Avatar, AuthedImage, Button, Card, EmptyState, Modal, PageSpinner, Skeleton } from '../../components/ui';
import { openFile, validateFiles } from '../../lib/files';
import { cn, uuid } from '../../lib/utils';
import { dateShort, timeAgo } from '../../lib/format';

const timeOnly = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const isImg = (u) => /\.(jpe?g|png|webp)$/i.test(u);

function Ticks({ m }) {
  if (m.status === 'sending') return <Clock className="h-3.5 w-3.5 opacity-70" aria-label="Sending" />;
  if (m.status === 'failed') return <AlertCircle className="h-3.5 w-3.5 text-rose-300" aria-label="Failed" />;
  if (m.readAt) return <CheckCheck className="h-3.5 w-3.5 text-sky-300" aria-label="Read" />;
  if (m.deliveredAt) return <CheckCheck className="h-3.5 w-3.5 opacity-70" aria-label="Delivered" />;
  return <Check className="h-3.5 w-3.5 opacity-70" aria-label="Sent" />;
}

function Bubble({ m, mine, onRetry }) {
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%]',
          mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200'
        )}
      >
        {m.attachments?.length > 0 && (
          <div className="mb-2 grid gap-2">
            {m.attachments.map((u) =>
              isImg(u) ? (
                <AuthedImage key={u} url={u} alt="Attachment" className="max-h-60 rounded-lg" />
              ) : (
                <button
                  key={u}
                  onClick={() => openFile(u)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold',
                    mine ? 'bg-white/15' : 'bg-slate-100'
                  )}
                >
                  <FileText className="h-4 w-4" aria-hidden />
                  Open document
                </button>
              )
            )}
          </div>
        )}
        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
        <p className={cn('mt-1 flex items-center justify-end gap-1 text-[11px]', mine ? 'text-brand-100' : 'text-slate-400')}>
          {timeOnly(m.createdAt)}
          {mine && <Ticks m={m} />}
        </p>
        {m.status === 'failed' && (
          <button onClick={() => onRetry(m)} className="mt-1 text-xs font-semibold underline">
            Failed to send. Tap to retry
          </button>
        )}
      </div>
    </div>
  );
}

function NewConversation({ open, onClose, onPick }) {
  const q = useQuery({
    queryKey: ['chat', 'partners'],
    queryFn: async () => (await api.get('/chat/partners')).data.data,
    enabled: open,
  });
  return (
    <Modal open={open} onClose={onClose} title="New conversation" description="People you can message through a shared property.">
      {q.isLoading ? (
        <PageSpinner />
      ) : !q.data?.partners?.length ? (
        <EmptyState
          icon={MessagesSquare}
          title="Nobody to message yet"
          text="You can chat once you and a landlord or tenant share a property."
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {q.data.partners.map((p) => (
            <li key={p.user._id}>
              <button
                onClick={() => onPick(p.user._id)}
                className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50"
              >
                <Avatar name={p.user.name} />
                <span>
                  <span className="block font-semibold text-slate-900">{p.user.name}</span>
                  <span className="block text-xs text-slate-500">{p.properties.map((x) => x.title).join(', ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function Chat() {
  const { user } = useAuth();
  const { connected, presence, typing, emitAck, emit } = useSocket();
  const qc = useQueryClient();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const threadId = sp.get('thread') || '';
  const [newOpen, setNewOpen] = useState(false);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [blocked, setBlocked] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const scroller = useRef(null);
  const stick = useRef(true);
  const lastTyping = useRef(0);
  const idleTimer = useRef(null);

  const threads = useQuery({ queryKey: ['chat', 'threads'], queryFn: async () => (await api.get('/chat/threads')).data.data });
  const thread = threads.data?.find((t) => t._id === threadId);
  const other = thread ? (user.role === 'tenant' ? thread.landlord : thread.tenant) : null;
  const msgs = useQuery({
    queryKey: ['chat', 'messages', threadId],
    queryFn: async () => (await api.get(`/chat/threads/${threadId}/messages`, { params: { limit: 30 } })).data.data,
    enabled: !!threadId,
  });
  const list = useMemo(() => msgs.data || [], [msgs.data]);

  // join the room (membership verified by the server) and mark as read; fall back to REST if the socket is down
  useEffect(() => {
    if (!threadId) return undefined;
    setBlocked(null);
    setAtEnd(false);
    stick.current = true;
    let alive = true;
    (async () => {
      if (connected) {
        await emitAck('thread:join', threadId);
        const r = await emitAck('thread:opened', { threadId });
        if (alive && r?.ok) {
          qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
          qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
        }
      } else {
        api
          .post(`/chat/threads/${threadId}/read`)
          .then(() => {
            qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
            qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
          })
          .catch(() => {});
      }
    })();
    return () => {
      alive = false;
      emit('thread:leave', threadId);
    };
  }, [threadId, connected, emitAck, emit, qc]);

  // mark newly arrived messages as read while the thread is open and the tab is visible
  const lastIncoming = list.filter((m) => String(m.from?._id || m.from) !== user.id && !m.readAt).length;
  useEffect(() => {
    if (!threadId || !lastIncoming || document.visibilityState !== 'visible') return;
    if (connected) emitAck('message:read:bulk', { threadId });
    else api.post(`/chat/threads/${threadId}/read`).catch(() => {});
  }, [lastIncoming, threadId, connected, emitAck]);

  // auto-scroll only if the user is already near the bottom
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [list.length, typing[threadId]]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const el = scroller.current;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const patch = useCallback(
    (fn) => qc.setQueryData(['chat', 'messages', threadId], (old) => (old ? fn(old) : old)),
    [qc, threadId]
  );

  const loadOlder = async () => {
    if (!list.length) return;
    setLoadingOlder(true);
    try {
      const { data } = await api.get(`/chat/threads/${threadId}/messages`, {
        params: { limit: 30, before: list.find((m) => !String(m._id).startsWith('tmp-'))?.createdAt },
      });
      if (data.data.length < 30) setAtEnd(true);
      const el = scroller.current;
      const prev = el.scrollHeight;
      stick.current = false;
      patch((old) => [...data.data.filter((m) => !old.some((o) => o._id === m._id)), ...old]);
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight - prev;
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoadingOlder(false);
    }
  };

  const deliver = useCallback(
    async (m) => {
      const payload = { threadId, body: m.body, attachments: m.attachments, clientMessageId: m.clientMessageId };
      let res;
      if (connected) res = await emitAck('message:send', payload);
      else {
        try {
          res = {
            ok: true,
            message: (
              await api.post(`/chat/threads/${threadId}/messages`, {
                body: m.body,
                attachments: m.attachments,
                clientMessageId: m.clientMessageId,
              })
            ).data.data,
          };
        } catch (e) {
          res = { ok: false, error: normalizeApiError(e).message, status: normalizeApiError(e).status };
        }
      }
      if (res?.ok) {
        patch((old) => {
          const without = old.filter((x) => x.clientMessageId !== m.clientMessageId || x._id === res.message._id);
          return without.some((x) => x._id === res.message._id)
            ? without.map((x) => (x._id === res.message._id ? { ...x, ...res.message } : x))
            : without.map((x) => (x.clientMessageId === m.clientMessageId ? res.message : x));
        });
        qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
      } else {
        if (/active tenancy/i.test(res?.error || '')) {
          setBlocked(res.error);
          patch((old) => old.filter((x) => x.clientMessageId !== m.clientMessageId));
        } else patch((old) => old.map((x) => (x.clientMessageId === m.clientMessageId ? { ...x, status: 'failed' } : x)));
        if (!/active tenancy/i.test(res?.error || '')) toast.error(res?.error || 'Message not sent');
      }
    },
    [threadId, connected, emitAck, patch, qc, toast]
  );

  const send = async () => {
    const body = text.trim();
    if ((!body && !files.length) || uploading) return;
    let attachments = [];
    if (files.length) {
      setUploading(true);
      try {
        const fd = new FormData();
        files.forEach((f) => fd.append('files', f));
        attachments = (await api.post('/chat/attachments', fd)).data.data.attachments;
      } catch (e) {
        toast.error(errorMessage(e));
        setUploading(false);
        return;
      }
      setUploading(false);
    }
    const cid = uuid();
    const optimistic = {
      _id: `tmp-${cid}`,
      clientMessageId: cid,
      thread: threadId,
      from: { _id: user.id, name: user.name },
      body,
      attachments,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    stick.current = true;
    patch((old) => [...old, optimistic]);
    setText('');
    setFiles([]);
    emit('typing', { threadId, isTyping: false });
    deliver(optimistic);
  };
  const retry = (m) => {
    patch((old) => old.map((x) => (x._id === m._id ? { ...x, status: 'sending' } : x)));
    deliver(m);
  };

  const onType = (v) => {
    setText(v);
    const now = Date.now();
    if (connected && now - lastTyping.current > 2000) {
      lastTyping.current = now;
      emit('typing', { threadId, isTyping: true });
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => emit('typing', { threadId, isTyping: false }), 3000);
  };

  const pick = async (otherUserId) => {
    try {
      const { data } = await api.post('/chat/threads', { otherUserId });
      setNewOpen(false);
      qc.invalidateQueries({ queryKey: ['chat', 'threads'] });
      setSp({ thread: data.data._id });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const showList = !threadId;
  return (
    <Card className="flex h-[calc(100vh-9.5rem)] min-h-[32rem] overflow-hidden">
      {/* thread list */}
      <aside
        className={cn(
          'w-full flex-col border-r border-slate-200 bg-white md:flex md:w-80 md:shrink-0',
          showList ? 'flex' : 'hidden'
        )}
        aria-label="Conversations"
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <h1 className="text-lg font-bold">Messages</h1>
          <Button size="sm" variant="soft" icon={MessageCirclePlus} onClick={() => setNewOpen(true)}>
            New
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {threads.isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : !threads.data?.length ? (
            <EmptyState
              icon={MessagesSquare}
              title="No conversations yet"
              text="Start one with a landlord or tenant you share a property with."
              action={
                <Button size="sm" onClick={() => setNewOpen(true)}>
                  Start a conversation
                </Button>
              }
            />
          ) : (
            <ul>
              {threads.data.map((t) => {
                const o = user.role === 'tenant' ? t.landlord : t.tenant;
                const active = t._id === threadId;
                return (
                  <li key={t._id}>
                    <button
                      onClick={() => setSp({ thread: t._id })}
                      className={cn(
                        'flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3.5 text-left transition hover:bg-slate-50',
                        active && 'bg-brand-50/60'
                      )}
                    >
                      <span className="relative">
                        <Avatar name={o?.name} />
                        {presence[o?._id] && (
                          <span
                            className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
                            aria-label="Online"
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-semibold text-slate-900">{o?.name}</span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {t.lastMessageAt ? timeAgo(t.lastMessageAt).replace(' ago', '') : ''}
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={cn('truncate text-sm', t.unreadCount ? 'font-semibold text-slate-800' : 'text-slate-500')}
                          >
                            {t.lastMessage || t.property?.title || 'No messages yet'}
                          </span>
                          {t.unreadCount > 0 && (
                            <span className="grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
                              {t.unreadCount}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* conversation */}
      <section
        className={cn('min-w-0 flex-1 flex-col bg-slate-50 md:flex', showList ? 'hidden' : 'flex')}
        aria-label="Conversation"
      >
        {!threadId ? (
          <div className="grid flex-1 place-items-center">
            <EmptyState icon={MessagesSquare} title="Select a conversation" text="Pick someone on the left or start a new one." />
          </div>
        ) : !thread && !threads.isLoading ? (
          <div className="grid flex-1 place-items-center">
            <EmptyState
              title="Conversation not found"
              action={
                <Button size="sm" onClick={() => setSp({})}>
                  Back
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
              <button
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                onClick={() => setSp({})}
                aria-label="Back to conversations"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <span className="relative">
                <Avatar name={other?.name} />
                {presence[other?._id] && (
                  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">{other?.name}</p>
                <p className="truncate text-xs text-slate-500" aria-live="polite">
                  {typing[threadId] ? (
                    <span className="font-semibold text-brand-600">typing…</span>
                  ) : presence[other?._id] ? (
                    'Online'
                  ) : (
                    thread?.property?.title || 'Offline'
                  )}
                </p>
              </div>
            </header>
            <div
              ref={scroller}
              onScroll={onScroll}
              className="flex-1 space-y-2 overflow-y-auto px-4 py-4"
              role="log"
              aria-live="polite"
              aria-label="Messages"
            >
              {msgs.isLoading ? (
                <PageSpinner />
              ) : msgs.isError ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Couldn't load messages.{' '}
                  <button className="font-semibold text-brand-600" onClick={() => msgs.refetch()}>
                    Retry
                  </button>
                </p>
              ) : (
                <>
                  {list.length >= 30 && !atEnd && (
                    <div className="text-center">
                      <Button size="sm" variant="ghost" loading={loadingOlder} onClick={loadOlder}>
                        Load earlier messages
                      </Button>
                    </div>
                  )}
                  {list.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello 👋</p>}
                  {list.map((m, i) => {
                    const mine = String(m.from?._id || m.from) === user.id;
                    const newDay = i === 0 || !isSameDay(new Date(list[i - 1].createdAt), new Date(m.createdAt));
                    return (
                      <div key={m._id}>
                        {newDay && (
                          <p className="my-3 text-center text-xs font-semibold text-slate-400">{dateShort(m.createdAt)}</p>
                        )}
                        <Bubble m={m} mine={mine} onRetry={retry} />
                      </div>
                    );
                  })}
                </>
              )}
            </div>
            {blocked ? (
              <Alert tone="warn" className="m-3">
                {blocked}. You can still read the history.
              </Alert>
            ) : (
              <div className="border-t border-slate-200 bg-white p-3">
                {files.length > 0 && (
                  <ul className="mb-2 flex flex-wrap gap-2">
                    {files.map((f, i) => (
                      <li
                        key={`${f.name}${i}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-xs font-medium"
                      >
                        {f.name}
                        <button
                          onClick={() => setFiles(files.filter((_, j) => j !== i))}
                          aria-label={`Remove ${f.name}`}
                          className="rounded-full p-0.5 hover:bg-slate-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                  className="flex items-end gap-2"
                >
                  <label
                    className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
                    title="Attach a file"
                  >
                    <Paperclip className="h-5 w-5" aria-hidden />
                    <span className="sr-only">Attach a file</span>
                    <input
                      type="file"
                      className="sr-only"
                      multiple
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => {
                        const { accepted, errors } = validateFiles([...e.target.files], {
                          allowPdf: true,
                          max: 5,
                          existing: files.length,
                        });
                        errors.forEach((x) => toast.error(x));
                        setFiles([...files, ...accepted]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <textarea
                    value={text}
                    onChange={(e) => onType(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    rows={1}
                    maxLength={4000}
                    placeholder="Type a message…"
                    aria-label="Message"
                    className="input max-h-32 min-h-[2.75rem] resize-none"
                  />
                  <Button
                    type="submit"
                    className="h-11 w-11 !p-0"
                    loading={uploading}
                    disabled={!text.trim() && !files.length}
                    aria-label="Send message"
                  >
                    <Send className="h-5 w-5" aria-hidden />
                  </Button>
                </form>
                {!connected && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    You're offline. Messages will be sent over a slower connection until live chat reconnects.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>
      <NewConversation open={newOpen} onClose={() => setNewOpen(false)} onPick={pick} />
    </Card>
  );
}
