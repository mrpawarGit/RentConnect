'use strict';
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { KINDS, MIME_EXT, dirFor, ensureUploadDirs, matchesMagic, urlFor, removeFiles } = require('../utils/fileUpload');

ensureUploadDirs();

/**
 * upload('maintenance', { field: 'files', maxCount: 5 })
 * Never trusts the client filename: the stored name is random and its extension is derived from
 * the validated MIME type. After saving, magic bytes are checked so a renamed .exe is rejected.
 * Sets req.uploadedUrls = [stored urls] and req.files (multer default).
 */
function upload(kind, { field = 'files', maxCount = 5 } = {}) {
  const cfg = KINDS[kind];
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, dirFor(kind)),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${MIME_EXT[file.mimetype]}`),
  });
  const m = multer({
    storage,
    limits: { fileSize: env.MAX_FILE_SIZE, files: maxCount },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const okExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext);
      if (!cfg.mimes.includes(file.mimetype) || !okExt || MIME_EXT[file.mimetype] === undefined) {
        return cb(ApiError.badRequest(`Unsupported file type for ${kind}. Allowed: ${cfg.mimes.join(', ')}`));
      }
      return cb(null, true);
    },
  }).array(field, maxCount);

  const verify = (req, _res, next) => {
    const files = req.files || [];
    for (const f of files) {
      if (!matchesMagic(f.path, f.mimetype)) {
        removeFiles(files);
        return next(ApiError.badRequest('File content does not match its declared type'));
      }
    }
    req.uploadedUrls = files.map((f) => urlFor(kind, f.filename));
    return next();
  };
  // If any later middleware fails validation, controllers/services call removeFiles(req.files).
  return [m, verify];
}

module.exports = { upload };
