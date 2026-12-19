'use strict';
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const { corsOptions } = require('./config/cors');
const { UPLOAD_ROOT } = require('./utils/fileUpload');
const path = require('path');
const mongoose = require('mongoose');
const requestLogger = require('./middleware/requestLogger');
const { apiLimiter } = require('./middleware/rateLimiter');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // images are loaded cross-origin by the SPA
app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(requestLogger);

// Only non-sensitive kinds are served statically. Private files go through /api/v1/files.
app.use('/uploads/property-images', express.static(path.join(UPLOAD_ROOT, 'property-images'), { index: false, dotfiles: 'deny' }));
app.use('/uploads/profile-images', express.static(path.join(UPLOAD_ROOT, 'profile-images'), { index: false, dotfiles: 'deny' }));

app.get('/health', (_req, res) =>
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: env.NODE_ENV,
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
);

// Swagger UI (relaxed CSP only on this path: the UI needs inline styles/scripts)
app.use(
  '/api-docs',
  (req, res, next) => {
    res.removeHeader('Content-Security-Policy');
    next();
  },
  require('swagger-ui-express').serve,
  require('swagger-ui-express').setup(require('./docs/openapi').build(), { customSiteTitle: 'RentConnect API' })
);
app.get('/api-docs.json', (_req, res) => res.json(require('./docs/openapi').build()));

app.use('/api', apiLimiter);
app.use('/api/v1', require('./routes'));
app.use('/api', require('./routes/legacyRoutes')); // compatibility aliases for the pre-v1 frontend

app.use(notFound);
app.use(errorHandler);

module.exports = app;
