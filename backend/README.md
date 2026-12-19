# RentConnect Backend (v2)

Tenant–landlord property management platform: Node.js · Express · MongoDB/Mongoose · Socket.IO · JWT. Everything is free/open-source and runs locally with no paid services.

**Roles:** `admin` (platform, created by seeder) · `landlord` (own properties, tenants, rent, maintenance) · `tenant` (own tenancy, rent claims, requests). Public sign-up creates **tenants only**.

## Quick start

```bash
npm install
cp .env.example .env          # then set JWT_SECRET (see the file for a one-liner that generates one)
# start MongoDB (installed locally, or:  docker run -d -p 27017:27017 -v rc_mongo:/data/db mongo:7)
npm run seed:admin            # creates admin@email.com / 123456 (forced to change it at first login)
npm run dev                   # or: npm start        → http://localhost:5000  ·  docs: /api-docs  ·  health: /health
```

**Seeder:** `npm run seed:admin` (alias `npm run seed`). Idempotent: never duplicates or overwrites an existing admin and never runs on server start. Override with `ADMIN_NAME/ADMIN_EMAIL/ADMIN_PASSWORD`. With `NODE_ENV=production` it **refuses** the weak default and any password shorter than 12 chars / without upper+lower+digit+symbol. Exit code 0 on success/already-exists, 1 on error.

### Docker

```bash
export JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
docker compose up --build          # MongoDB (single-node replica set, persistent volume) + backend (uploads volume)
docker compose exec backend npm run seed:admin
```

For production set a strong `ADMIN_PASSWORD` first. (`NODE_ENV` defaults to `production` in compose.)

## Scripts

|                                          |                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev` / `start`                  | nodemon / node                                                                             |
| `npm test`                               | Jest + Supertest on an in-memory MongoDB replica set (`mongodb-memory-server`)             |
| `npm run lint` · `npm run format`        | ESLint · Prettier                                                                          |
| `npm run seed:admin` · `npm run migrate` | admin seeder · upgrade a database created by the _old_ backend (see docs/API_MIGRATION.md) |

**Tests:** `mongodb-memory-server` downloads a MongoDB binary on first run (needs internet once). Offline/air-gapped? Point it at a local binary: `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm test`.

## Owner access requests (how landlords join)

Public sign-up only ever creates tenants. A prospective owner submits `POST /api/v1/auth/owner-requests` (name, email, phone, number of properties, message); the answer is always the same, so the form can't be used to discover registered emails. Admins list requests at `GET /api/v1/admin/owner-requests` and decide with `POST …/:id/approve` (creates the landlord with a random 12-character temporary password, returned **once** to the approving admin to hand over; the user must change it at first login) or `POST …/:id/reject` (reason required). Both are audited and atomic, so concurrent approvals create exactly one account. The admin dashboard exposes `users.pendingOwnerRequests`.

## Configuration

All variables are validated at start-up (`config/env.js`); the app refuses to boot when something required is missing/invalid. See **`.env.example`** for every option: secrets & token lifetimes, `CLIENT_URL`/`EXTRA_CORS_ORIGINS`, upload dir/limits, job switches, cron expressions, `JOB_TIMEZONE`, rate limits, log level.

## Documentation

[`/api-docs`](http://localhost:5000/api-docs) Swagger UI · [API conventions](docs/API_DOCUMENTATION.md) · [Socket.IO events](docs/SOCKET_DOCUMENTATION.md) · [Authorization matrix](docs/AUTHORIZATION_MATRIX.md) · [Database design](docs/DATABASE_DESIGN.md) · [Migration from the old API](docs/API_MIGRATION.md)

## Architecture

```
routes/       URL → middleware (authenticate, authorize, validate, upload) → controller
controllers/  thin: read request, call a service, send ApiResponse
services/     business rules, ownership scoping, atomic state changes, notifications, audit
models/       schemas, indexes
middleware/   authenticate · authorize · validate · errorHandler · rateLimiter · upload · requestLogger
validators/   Joi schemas (also generate the Swagger request schemas)
sockets/      auth · chat · presence · notifications   (all call the same chatService as REST)
jobs/         node-cron schedules + MongoDB lock (jobRunner)
config/ utils/ seeders/ scripts/ docs/ tests/
```

Deliberate deviations from the suggested layout: there is **no `repositories/` layer** (Mongoose models behind services are enough; adding a pass-through layer would only be ceremony) and landlord/tenant endpoints live in the property/invoice controllers rather than separate `landlordController`/`tenantController` files.

## Security summary

Helmet · CORS allow-list · rate limits (strict on auth) · 100 KB body cap · Joi validation with unknown-key stripping (mass-assignment) · bcrypt · short-lived JWT + hashed rotating refresh tokens with reuse detection · live user/status check on every request and socket · scoped queries (IDOR → 404) · atomic payment state changes · hashed single-use reset tokens · upload validation (MIME + extension + magic bytes + random names, private files behind authorization) · audit log · secrets redacted from logs · no stack traces/DB errors in responses · CSV formula-injection guard.

## Background jobs

`node-cron`, all configurable: monthly invoice generation (per-property `rentSettings`: `autoGenerate`, `billingDay` 1–28, `dueDaysAfterBilling`), overdue detection, due-date and maintenance reminders, cleanup of expired tokens and old notifications. Each run claims a `JobRun` document (unique `job+runKey`) so **it executes once even with several app instances**; failed runs are retried up to 3 times; stale locks from crashed instances are taken over after 30 min. **Timezone:** cron times _and_ the notion of "today/billing day" use `JOB_TIMEZONE` (IANA name, default `UTC`). Invoice generation catches up if the server was down on the billing day.

## Production notes

- **Secrets:** a `.env` file was inside the zip you gave me – treat every value in it as exposed and rotate them (especially `JWT_SECRET`, DB password). `.env` is git-ignored here.
- **Uploads** are on local disk (`UPLOAD_DIR`). In Docker mount a volume (compose does); on a VM use an absolute path outside the release directory and back it up with the database. Behind nginx set `client_max_body_size ≥ MAX_FILE_SIZE`.
- **Reverse proxy / HTTPS:** terminate TLS in front; keep `TRUST_PROXY` = number of proxies; forward WebSocket upgrades.
- **Several instances:** REST and jobs are safe. Socket.IO presence/rooms are in-memory per process, so with >1 instance either use sticky sessions _and_ accept that presence/real-time fan-out is per instance, or add the free `@socket.io/mongo-adapter`. Single instance is fully supported.
- **MongoDB:** use a replica set (compose does) to get transactions; back up with `mongodump`.
- Email is not sent (no free provider assumed): password-reset links are only visible in development via `/api/v1/dev/mailbox`. To go live, replace the `devMailbox.push` call in `authService.forgotPassword` with an SMTP sender (e.g. `nodemailer` + your own server).

## Dependency audit status (`npm audit --omit=dev`)

- **mongoose → mongodb driver (critical advisory, SRV validation):** only fixed by Mongoose 9 (major). I could not verify Mongoose 9 in my environment, so this ships on the fully-tested Mongoose 8. The advisory concerns `mongodb+srv://` URIs resolved through attacker-controlled DNS; a local/Docker `mongodb://` URI is not affected. Before deploying with an SRV/Atlas-style URI, upgrade (`npm i mongoose@9`) and run `npm test` against your MongoDB version.
- **exceljs → unzipper/archiver/glob (high/moderate):** the issues affect _reading_ untrusted zip/xlsx files. This app only _writes_ workbooks from its own data and never parses uploaded zips, so they are not reachable. Re-check `npm audit` periodically.
