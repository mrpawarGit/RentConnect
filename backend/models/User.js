'use strict';
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'landlord', 'tenant'], required: true, index: true },
    phone: { type: String, trim: true, maxlength: 30 },
    profileImage: { type: String },
    contactInfo: { type: String, maxlength: 500 }, // legacy field kept for frontend compatibility
    status: { type: String, enum: ['active', 'suspended', 'inactive'], default: 'active', index: true },
    emailVerified: { type: Boolean, default: false },
    mustChangePassword: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

UserSchema.index({ name: 'text' });
UserSchema.index({ role: 1, status: 1, createdAt: -1 });

// Hash only when the password field was set/changed. Legacy users already hold bcrypt hashes
// and are untouched until they change their password.
UserSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  if (!/^\$2[aby]\$/.test(this.password)) {
    this.password = await bcrypt.hash(this.password, env.BCRYPT_ROUNDS);
  }
  if (!this.isNew) this.passwordChangedAt = new Date();
  return next();
});

UserSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

UserSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone,
    profileImage: this.profileImage,
    status: this.status,
    emailVerified: this.emailVerified,
    mustChangePassword: this.mustChangePassword,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

UserSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
