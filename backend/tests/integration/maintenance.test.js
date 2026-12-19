'use strict';
const db = require('../helpers/db');
const { api, actor, setup, adminActor } = require('../helpers/factory');
const MaintenanceRequest = require('../../models/MaintenanceRequest');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const create = (t, propertyId, o = {}) =>
  api()
    .post('/api/v1/maintenance')
    .set(t.auth())
    .send({ propertyId, category: 'plumbing', urgency: 'high', description: 'Kitchen sink is leaking', ...o });

describe('maintenance workflow', () => {
  test('tenant creates a request; timeline starts; landlord notified; landlord derived from property', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const res = await create(tenant, propertyId, { landlord: tenant.id });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.landlord).toBe(landlord.id);
    expect(res.body.data.timeline).toHaveLength(1);
    expect((await api().get('/api/v1/notifications').set(landlord.auth())).body.data.map((n) => n.type)).toContain('maintenance_created');
  });

  test('requires an active tenancy; validates category', async () => {
    const { propertyId } = await setup();
    const outsider = await actor('tenant');
    expect((await create(outsider, propertyId)).status).toBe(403);
    const { tenant, propertyId: p2 } = await setup();
    expect((await create(tenant, p2, { category: 'magic' })).status).toBe(400);
  });

  test('landlords cannot create requests', async () => {
    const { landlord, propertyId } = await setup();
    expect((await create(landlord, propertyId)).status).toBe(403);
  });

  test('landlord moves the status; every change adds a timeline entry; completion stores notes and notifies', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const id = (await create(tenant, propertyId)).body.data._id;
    const s1 = await api()
      .patch(`/api/v1/maintenance/${id}/status`)
      .set(landlord.auth())
      .send({ status: 'in_progress', note: 'Plumber on the way' });
    expect(s1.status).toBe(200);
    const s2 = await api()
      .patch(`/api/v1/maintenance/${id}/status`)
      .set(landlord.auth())
      .send({ status: 'completed', resolutionNotes: 'Replaced washer' });
    expect(s2.body.data.status).toBe('completed');
    expect(s2.body.data.resolutionNotes).toBe('Replaced washer');
    const detail = await api().get(`/api/v1/maintenance/${id}`).set(tenant.auth());
    expect(detail.body.data.timeline.map((t) => t.action)).toEqual(['created', 'in_progress', 'completed']);
    expect(detail.body.data.timeline[1].fromStatus).toBe('pending');
    expect((await api().get('/api/v1/notifications').set(tenant.auth())).body.data.map((n) => n.type)).toContain('maintenance_completed');
    // terminal state is final
    expect((await api().patch(`/api/v1/maintenance/${id}/status`).set(landlord.auth()).send({ status: 'pending' })).status).toBe(409);
  });

  test('ownership: other landlords/tenants can neither read nor change a request', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const id = (await create(tenant, propertyId)).body.data._id;
    const evilL = await actor('landlord');
    const evilT = await actor('tenant');
    for (const a of [evilL, evilT]) expect((await api().get(`/api/v1/maintenance/${id}`).set(a.auth())).status).toBe(404);
    expect((await api().patch(`/api/v1/maintenance/${id}/status`).set(evilL.auth()).send({ status: 'completed' })).status).toBe(404);
    expect((await api().post(`/api/v1/maintenance/${id}/assign`).set(evilL.auth()).send({ name: 'Bob' })).status).toBe(404);
    expect((await api().post(`/api/v1/maintenance/${id}/comments`).set(evilT.auth()).send({ note: 'hi' })).status).toBe(404);
    expect((await MaintenanceRequest.findById(id)).status).toBe('pending');
    expect(landlord).toBeTruthy();
  });

  test('tenant may only cancel their own pending request; cannot complete it', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const id = (await create(tenant, propertyId)).body.data._id;
    expect((await api().patch(`/api/v1/maintenance/${id}/status`).set(tenant.auth()).send({ status: 'completed' })).status).toBe(403);
    expect((await api().patch(`/api/v1/maintenance/${id}/status`).set(tenant.auth()).send({ status: 'cancelled' })).status).toBe(200);
    const id2 = (await create(tenant, propertyId)).body.data._id;
    await api().patch(`/api/v1/maintenance/${id2}/status`).set(landlord.auth()).send({ status: 'in_progress' });
    expect((await api().patch(`/api/v1/maintenance/${id2}/status`).set(tenant.auth()).send({ status: 'cancelled' })).status).toBe(403);
  });

  test('assign + comments from both sides; assignment with a date schedules the request', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const id = (await create(tenant, propertyId)).body.data._id;
    const as = await api()
      .post(`/api/v1/maintenance/${id}/assign`)
      .set(landlord.auth())
      .send({ name: 'Bob the Plumber', contact: '555-0100', scheduledFor: new Date(Date.now() + 86400000).toISOString() });
    expect(as.status).toBe(200);
    expect(as.body.data.status).toBe('scheduled');
    expect((await api().post(`/api/v1/maintenance/${id}/comments`).set(tenant.auth()).send({ note: 'Gate code is 1234' })).status).toBe(
      200
    );
    expect((await api().post(`/api/v1/maintenance/${id}/comments`).set(landlord.auth()).send({ note: 'Noted' })).status).toBe(200);
    const d = (await api().get(`/api/v1/maintenance/${id}`).set(tenant.auth())).body.data;
    expect(d.timeline.map((t) => t.action)).toEqual(['created', 'assigned', 'scheduled', 'comment', 'comment']);
    expect((await api().post(`/api/v1/maintenance/${id}/assign`).set(tenant.auth()).send({ name: 'Me' })).status).toBe(403);
  });

  test('filters, scoping, and admin read-only access', async () => {
    const { landlord, tenant, propertyId } = await setup();
    await create(tenant, propertyId, { urgency: 'low' });
    await create(tenant, propertyId, { urgency: 'emergency', category: 'electrical' });
    const f = await api().get('/api/v1/maintenance?urgency=emergency').set(landlord.auth());
    expect(f.body.data).toHaveLength(1);
    const other = await setup();
    expect((await api().get('/api/v1/maintenance').set(other.landlord.auth())).body.data).toHaveLength(0);
    const admin = await adminActor();
    expect((await api().get('/api/v1/maintenance').set(admin.auth())).body.meta.total).toBe(2);
    const id = f.body.data[0]._id;
    expect((await api().patch(`/api/v1/maintenance/${id}/status`).set(admin.auth()).send({ status: 'completed' })).status).toBe(403);
  });

  test('image attachments are stored privately and only visible to the two parties', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
    const res = await api()
      .post('/api/v1/maintenance')
      .set(tenant.auth())
      .field('propertyId', propertyId)
      .field('category', 'hvac')
      .field('description', 'AC not cooling')
      .attach('files', jpg, { filename: 'ac.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    const url = res.body.data.attachments[0];
    expect(url).toMatch(/^\/api\/v1\/files\/maintenance\//);
    expect((await api().get(url).set(landlord.auth())).status).toBe(200);
    expect((await api().get(url).set(tenant.auth())).status).toBe(200);
    expect(
      (
        await api()
          .get(url)
          .set((await actor('tenant')).auth())
      ).status
    ).toBe(404);
    expect((await api().get(url)).status).toBe(401);
  });
});
