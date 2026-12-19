'use strict';
/**
 * Idempotent admin seeder. Run explicitly:  npm run seed:admin
 * Never overwrites an existing account and never runs on server start.
 */
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');

const WEAK_DEFAULT = '123456';

function validateProductionPassword(pw) {
  if (pw === WEAK_DEFAULT) return 'ADMIN_PASSWORD still has the weak development default';
  if (pw.length < 12 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
    return 'ADMIN_PASSWORD must be at least 12 characters with upper, lower, digit and symbol in production';
  }
  return null;
}

/** Core logic, exported for tests. Assumes mongoose is already connected. */
async function seedAdmin({
  name = env.ADMIN_NAME,
  email = env.ADMIN_EMAIL,
  password = env.ADMIN_PASSWORD,
  production = env.isProd,
  log = console.log,
} = {}) {
  email = String(email).trim().toLowerCase();
  if (production) {
    const problem = validateProductionPassword(password);
    if (problem) throw new Error(problem);
  }
  const existing = await User.findOne({ email });
  if (existing) {
    log(`Admin already exists (${email}). Nothing changed.`);
    return { created: false, user: existing };
  }
  const user = await User.create({
    name,
    email,
    password, // hashed by the User model pre-save hook (bcryptjs)
    role: 'admin',
    status: 'active',
    emailVerified: true, // seeded system account: trusted, no verification flow
    mustChangePassword: true, // force a password change at first login
  });
  log(`Admin created: ${email} (must change password on first login)`);
  return { created: true, user };
}

async function main() {
  try {
    await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log('Connected to MongoDB');
    await seedAdmin();
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error(`Admin seeding failed: ${err.message}`);
    try {
      await mongoose.disconnect();
    } catch (_) {
      /* ignore */
    }
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { seedAdmin, validateProductionPassword };
