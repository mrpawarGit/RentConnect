'use strict';
const fs = require('fs');
const path = require('path');
const env = require('../config/env');

const ROOT = path.resolve(__dirname, '..');
const UPLOAD_ROOT = path.isAbsolute(env.UPLOAD_DIR) ? env.UPLOAD_DIR : path.join(ROOT, env.UPLOAD_DIR);

/** kind -> directory, public?, allowed mimes. Private kinds are only served through an authorised endpoint. */
const KINDS = {
  'property-images': { dir: 'property-images', public: true, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  'profile-images': { dir: 'profile-images', public: true, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  maintenance: { dir: 'maintenance', public: false, mimes: ['image/jpeg', 'image/png', 'image/webp'] },
  'payment-proofs': { dir: 'payment-proofs', public: false, mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  chat: { dir: 'chat', public: false, mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
};

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP',
  'application/pdf': (b) => b.slice(0, 5).toString('latin1') === '%PDF-',
};

const dirFor = (kind) => path.join(UPLOAD_ROOT, KINDS[kind].dir);

function ensureUploadDirs() {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  for (const k of Object.keys(KINDS)) fs.mkdirSync(dirFor(k), { recursive: true });
}

function matchesMagic(filePath, mime) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    return Boolean(MAGIC[mime] && MAGIC[mime](buf));
  } finally {
    fs.closeSync(fd);
  }
}

/** Resolves a stored filename inside the kind directory; null if it would escape it (path traversal). */
function safeResolve(kind, filename) {
  if (!KINDS[kind]) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(filename) || filename.startsWith('.')) return null;
  const base = dirFor(kind);
  const full = path.resolve(base, filename);
  return full.startsWith(base + path.sep) ? full : null;
}

const publicUrl = (kind, filename) => `/uploads/${KINDS[kind].dir}/${filename}`;
const privateUrl = (kind, filename) => `/api/v1/files/${kind}/${filename}`;
const urlFor = (kind, filename) => (KINDS[kind].public ? publicUrl(kind, filename) : privateUrl(kind, filename));

function removeFiles(files = []) {
  for (const f of files) {
    try {
      fs.unlinkSync(f.path);
    } catch (_) {
      /* already gone */
    }
  }
}

module.exports = { UPLOAD_ROOT, KINDS, MIME_EXT, ensureUploadDirs, dirFor, matchesMagic, safeResolve, urlFor, removeFiles };
