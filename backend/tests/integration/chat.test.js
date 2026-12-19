'use strict';
const http = require('http');
const { io: ioc } = require('socket.io-client');
const db = require('../helpers/db');
const { api, actor, setup } = require('../helpers/factory');
const { attach } = require('../../sockets/socketServer');
const registry = require('../../utils/socketRegistry');
const Message = require('../../models/Message');
const Thread = require('../../models/Thread');
const Notification = require('../../models/Notification');

let server;
let port;
let io;
const clients = [];

beforeAll(async () => {
  await db.connect();
  server = http.createServer(require('../../app'));
  io = attach(server);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
});
afterAll(async () => {
  clients.forEach((c) => c.close());
  io.close();
  await new Promise((r) => server.close(r));
  await db.close();
});
beforeEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  registry.presence.clear();
  await db.clear();
});

const connect = (token, opts = {}) =>
  new Promise((resolve, reject) => {
    const s = ioc(`http://localhost:${port}`, {
      auth: token === undefined ? {} : { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      ...opts,
    });
    clients.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => reject(e));
  });
const emitAck = (s, ev, payload) =>
  new Promise((r) => s.timeout(3000).emit(ev, payload, (err, res) => r(err ? { ok: false, timeout: true } : res)));
const once = (s, ev, ms = 3000) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout waiting for ${ev}`)), ms);
    s.once(ev, (d) => {
      clearTimeout(t);
      res(d);
    });
  });
const nothing = (s, ev, ms = 400) =>
  new Promise((res, rej) => {
    const f = () => rej(new Error(`unexpected ${ev}`));
    s.once(ev, f);
    setTimeout(() => {
      s.off(ev, f);
      res();
    }, ms);
  });

async function chatSetup() {
  const ctx = await setup();
  const th = await api().post('/api/v1/chat/threads').set(ctx.tenant.auth()).send({ otherUserId: ctx.landlord.id });
  return { ...ctx, threadId: th.body.data._id };
}

describe('chat REST', () => {
  test('tenant and landlord can open the same thread; relationship is required', async () => {
    const { landlord, tenant, threadId } = await chatSetup();
    const again = await api().post('/api/v1/chat/threads').set(landlord.auth()).send({ otherUserId: tenant.id });
    expect(again.body.data._id).toBe(threadId);
    const stranger = await actor('tenant');
    const bad = await api().post('/api/v1/chat/threads').set(stranger.auth()).send({ otherUserId: landlord.id });
    expect(bad.status).toBe(403);
  });

  test('client cannot spoof the thread owner (tenantId of someone else)', async () => {
    const { landlord, tenant } = await chatSetup();
    const stranger = await actor('tenant');
    const spoof = await api()
      .post('/api/v1/chat/threads/ensure')
      .set(stranger.auth())
      .send({ tenantId: tenant.id, landlordId: landlord.id });
    expect(spoof.status).toBe(403);
  });

  test('send, history (paginated, oldest->newest), unread counters, read marks', async () => {
    const { landlord, tenant, threadId } = await chatSetup();
    for (const b of ['one', 'two', 'three']) {
      const r = await api()
        .post(`/api/v1/chat/threads/${threadId}/messages`)
        .set(tenant.auth())
        .send({ body: b, from: landlord.id, to: tenant.id });
      expect(r.status).toBe(201);
      expect(r.body.data.from._id).toBe(tenant.id); // sender is server-derived
      expect(r.body.data.to._id).toBe(landlord.id);
    }
    expect((await api().get('/api/v1/chat/unread').set(landlord.auth())).body.data.total).toBe(3);
    expect((await api().get('/api/v1/chat/unread').set(tenant.auth())).body.data.total).toBe(0);
    const h = await api().get(`/api/v1/chat/threads/${threadId}/messages?limit=2`).set(landlord.auth());
    expect(h.body.data.map((m) => m.body)).toEqual(['two', 'three']);
    const one = (await Message.findOne({ body: 'one' }))._id;
    expect((await api().patch(`/api/v1/chat/messages/${one}/read`).set(tenant.auth())).status).toBe(404); // sender cannot mark own as read
    expect((await api().patch(`/api/v1/chat/messages/${one}/read`).set(landlord.auth())).status).toBe(200);
    expect((await api().get('/api/v1/chat/unread').set(landlord.auth())).body.data.total).toBe(2);
    await api().post(`/api/v1/chat/threads/${threadId}/read`).set(landlord.auth());
    expect((await api().get('/api/v1/chat/unread').set(landlord.auth())).body.data.total).toBe(0);
    expect(await Message.countDocuments({ readAt: null })).toBe(0);
  });

  test('outsiders cannot read, send or mark threads they do not belong to', async () => {
    const { threadId } = await chatSetup();
    const evil = await actor('landlord');
    const evilT = await actor('tenant');
    for (const a of [evil, evilT]) {
      expect((await api().get(`/api/v1/chat/threads/${threadId}/messages`).set(a.auth())).status).toBe(404);
      expect((await api().post(`/api/v1/chat/threads/${threadId}/messages`).set(a.auth()).send({ body: 'hi' })).status).toBe(404);
      expect((await api().post(`/api/v1/chat/threads/${threadId}/read`).set(a.auth())).status).toBe(404);
      expect((await api().get('/api/v1/chat/threads').set(a.auth())).body.data).toHaveLength(0);
    }
  });

  test('messaging stops when the tenancy ends, history remains readable', async () => {
    const { landlord, tenant, propertyId, threadId } = await chatSetup();
    await api().post(`/api/v1/chat/threads/${threadId}/messages`).set(tenant.auth()).send({ body: 'before' });
    await api().delete(`/api/v1/properties/${propertyId}/tenants/${tenant.id}`).set(landlord.auth());
    expect((await api().post(`/api/v1/chat/threads/${threadId}/messages`).set(tenant.auth()).send({ body: 'after' })).status).toBe(403);
    expect((await api().get(`/api/v1/chat/threads/${threadId}/messages`).set(tenant.auth())).body.data).toHaveLength(1);
  });

  test('empty message and bogus attachment URLs are rejected; clientMessageId makes retries idempotent', async () => {
    const { tenant, threadId } = await chatSetup();
    const send = (b) => api().post(`/api/v1/chat/threads/${threadId}/messages`).set(tenant.auth()).send(b);
    expect((await send({ body: '   ' })).status).toBe(400);
    expect((await send({ body: 'x', attachments: ['http://evil.com/x.png'] })).status).toBe(400);
    await send({ body: 'hello', clientMessageId: 'abc' });
    await send({ body: 'hello', clientMessageId: 'abc' });
    expect(await Message.countDocuments({ body: 'hello' })).toBe(1);
  });

  test('a burst of messages collapses into one unread "new_message" notification', async () => {
    const { landlord, tenant, threadId } = await chatSetup();
    for (let i = 0; i < 4; i += 1)
      await api()
        .post(`/api/v1/chat/threads/${threadId}/messages`)
        .set(tenant.auth())
        .send({ body: `m${i}` });
    expect(await Notification.countDocuments({ recipient: landlord.id, type: 'new_message' })).toBe(1);
  });
});

describe('socket security', () => {
  test('connection requires a valid JWT of an active user', async () => {
    await expect(connect(undefined)).rejects.toThrow(/Unauthorized/);
    await expect(connect('garbage')).rejects.toThrow(/Unauthorized/);
    const t = await actor('tenant');
    const s = await connect(t.token);
    expect(s.connected).toBe(true);
    const sus = await actor('tenant');
    await require('../../models/User').updateOne({ _id: sus.id }, { status: 'suspended' });
    await expect(connect(sus.token)).rejects.toThrow(/Unauthorized/);
  });

  test('non-members cannot join a thread room: join, opened and typing are all refused', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const evil = await actor('tenant');
    const es = await connect(evil.token);
    const j = await emitAck(es, 'thread:join', threadId);
    expect(j.ok).toBe(false);
    expect((await emitAck(es, 'thread:join', { threadId })).ok).toBe(false);
    expect((await emitAck(es, 'thread:opened', { threadId })).ok).toBe(false);
    expect((await emitAck(es, 'thread:join', 'not-an-id')).ok).toBe(false);

    // the unauthorised socket must not receive anything from the thread room
    const ls = await connect(landlord.token);
    await emitAck(ls, 'thread:join', threadId);
    const quiet = nothing(es, 'typing');
    ls.emit('typing', { threadId, isTyping: true });
    // and its own typing events go nowhere
    const ts = await connect(tenant.token);
    await emitAck(ts, 'thread:join', threadId);
    const never = nothing(ls, 'typing');
    es.emit('typing', { threadId, isTyping: true });
    await quiet;
    await never;
    expect(io.sockets.adapter.rooms.get(`thread:${threadId}`).has(es.id)).toBe(false);
  });

  test('members join, exchange messages in real time; sender/recipient are server-derived', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    const ls = await connect(landlord.token);
    expect((await emitAck(ts, 'thread:join', threadId)).ok).toBe(true);
    expect((await emitAck(ls, 'thread:join', threadId)).ok).toBe(true);

    const got = once(ls, 'message:new');
    const ack = await emitAck(ts, 'message:send', { threadId, body: 'hello landlord', from: landlord.id, to: tenant.id, attachments: [] });
    expect(ack.ok).toBe(true);
    expect(ack.message.from._id).toBe(tenant.id);
    expect(ack.message.to._id).toBe(landlord.id);
    const msg = await got;
    expect(msg.body).toBe('hello landlord');
    expect(msg.from._id).toBe(tenant.id);
    expect((await Message.findById(msg._id)).deliveredAt).toBeTruthy(); // recipient was online
  });

  test('no duplicate delivery to a socket that joined the room, and none to outsiders', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    const ls = await connect(landlord.token);
    await emitAck(ls, 'thread:join', threadId);
    const evil = await connect((await actor('tenant')).token);
    let count = 0;
    ls.on('message:new', () => {
      count += 1;
    });
    let leaked = 0;
    evil.on('message:new', () => {
      leaked += 1;
    });
    await emitAck(ts, 'message:send', { threadId, body: 'once' });
    await new Promise((r) => setTimeout(r, 400));
    expect(count).toBe(1);
    expect(leaked).toBe(0);
  });

  test('multiple connections per user all receive events; offline only after the LAST disconnects', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    const l1 = await connect(landlord.token);
    const l2 = await connect(landlord.token);
    const g1 = once(l1, 'message:new');
    const g2 = once(l2, 'message:new');
    await emitAck(ts, 'message:send', { threadId, body: 'fan-out' });
    await Promise.all([g1, g2]);
    expect(registry.isOnline(landlord.id)).toBe(true);
    l1.close();
    await new Promise((r) => setTimeout(r, 300));
    expect(registry.isOnline(landlord.id)).toBe(true);
    const off = once(ts, 'user:offline');
    l2.close();
    const evt = await off;
    expect(evt.userId).toBe(landlord.id);
    expect(registry.isOnline(landlord.id)).toBe(false);
  });

  test('presence: counterpart is told when a user comes online', async () => {
    const { tenant, landlord } = await chatSetup();
    const ts = await connect(tenant.token);
    const on = once(ts, 'user:online');
    await connect(landlord.token);
    expect((await on).userId).toBe(landlord.id);
  });

  test('read receipts and typing indicators reach the other party', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    const ls = await connect(landlord.token);
    await emitAck(ts, 'thread:join', threadId);
    await emitAck(ls, 'thread:join', threadId);
    const typing = once(ls, 'typing');
    ts.emit('typing', { threadId, isTyping: true });
    expect((await typing).userId).toBe(tenant.id);

    await emitAck(ts, 'message:send', { threadId, body: 'read me' });
    const read = once(ts, 'message:read:bulk');
    const r = await emitAck(ls, 'thread:opened', { threadId });
    expect(r.ok).toBe(true);
    expect((await read).readerId).toBe(landlord.id);
    expect((await Thread.findById(threadId)).unreadForLandlord).toBe(0);
    expect(await Message.countDocuments({ readAt: null })).toBe(0);
  });

  test('offline recipient: message stored, unread counted, delivered when they connect', async () => {
    const { tenant, landlord, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    await emitAck(ts, 'message:send', { threadId, body: 'while you were out' });
    const m = await Message.findOne({ body: 'while you were out' });
    expect(m.deliveredAt).toBeNull();
    expect((await Thread.findById(threadId)).unreadForLandlord).toBe(1);
    const delivered = once(ts, 'message:delivered');
    await connect(landlord.token);
    expect(String((await delivered)._id)).toBe(String(m._id));
    expect((await Message.findById(m._id)).deliveredAt).toBeTruthy();
  });

  test('message sending is rate limited per socket', async () => {
    const { tenant, threadId } = await chatSetup();
    const ts = await connect(tenant.token);
    const results = [];
    for (let i = 0; i < 25; i += 1) results.push(await emitAck(ts, 'message:send', { threadId, body: `spam ${i}` }));
    expect(results.filter((r) => r.ok)).toHaveLength(20);
    expect(results.filter((r) => !r.ok)[0].error).toMatch(/too quickly/);
  });

  test('real-time notification arrives on the personal room', async () => {
    const t = await actor('tenant');
    const s = await connect(t.token);
    const n = once(s, 'notification:new');
    await require('../../services/notificationService').create({
      recipient: t.id,
      type: 'rent_due_reminder',
      title: 'Due',
      message: 'Rent due soon',
    });
    expect((await n).title).toBe('Due');
    const c = await emitAck(s, 'notification:count', {});
    expect(c.unread).toBe(1);
  });

  test('suspending a user disconnects their live sockets', async () => {
    const admin = await require('../helpers/factory').adminActor();
    const t = await actor('tenant');
    const s = await connect(t.token);
    const gone = new Promise((r) => s.once('disconnect', r));
    await api().patch(`/api/v1/admin/users/${t.id}/status`).set(admin.auth()).send({ status: 'suspended' });
    await gone;
    expect(s.connected).toBe(false);
  });
});
