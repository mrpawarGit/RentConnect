'use strict';
const request = require('supertest');
const app = require('../../app');
const User = require('../../models/User');
const { seedAdmin } = require('../../seeders/adminSeeder');

const api = () => request(app);
let n = 0;

async function createUser(role, overrides = {}) {
  n += 1;
  const password = overrides.password || 'Passw0rdTest';
  const user = await User.create({
    name: `${role} ${n}`,
    email: `${role}${n}@test.com`,
    role,
    status: 'active',
    ...overrides,
    password,
  });
  return { user, password };
}

async function login(email, password) {
  const res = await api().post('/api/v1/auth/login').send({ email, password });
  return res.body.data;
}

/** Creates a user and logs in, returning { user, token, refreshToken, id, auth() } */
async function actor(role, overrides = {}) {
  const { user, password } = await createUser(role, overrides);
  const d = await login(user.email, password);
  return {
    user,
    id: String(user._id),
    token: d.accessToken,
    refreshToken: d.refreshToken,
    password,
    auth: () => ({ Authorization: `Bearer ${d.accessToken}` }),
  };
}

async function adminActor() {
  const { user } = await seedAdmin({ email: 'root@test.com', password: 'AdminPassw0rd!', log: () => {} });
  await User.updateOne({ _id: user._id }, { $set: { mustChangePassword: false } });
  const d = await login('root@test.com', 'AdminPassw0rd!');
  return { user, id: String(user._id), token: d.accessToken, auth: () => ({ Authorization: `Bearer ${d.accessToken}` }) };
}

module.exports = { api, createUser, login, actor, adminActor };

// ---- domain helpers ----
async function setup() {
  const landlord = await actor('landlord');
  const tenant = await actor('tenant');
  const prop = await api()
    .post('/api/v1/properties')
    .set(landlord.auth())
    .send({ title: 'Sunny Flat', address: '1 High St', rentAmount: 1200 });
  const propertyId = prop.body.data._id;
  await api().post(`/api/v1/properties/${propertyId}/tenants`).set(landlord.auth()).send({ email: tenant.user.email });
  return { landlord, tenant, propertyId };
}
const dueIn = (days) => new Date(Date.now() + days * 86400000).toISOString();
async function makeInvoice(landlord, tenant, propertyId, over = {}) {
  const res = await api()
    .post('/api/v1/invoices')
    .set(landlord.auth())
    .send({
      tenantId: tenant.id,
      propertyId,
      billingMonth: '2030-01',
      dueDate: dueIn(10),
      ...over,
    });
  return res;
}
module.exports.setup = setup;
module.exports.makeInvoice = makeInvoice;
module.exports.dueIn = dueIn;
