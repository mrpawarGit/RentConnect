# RentConnect - [Live🔗🌐 ](https://rent-connect-kappa.vercel.app/)
*A modern tenant/landlord platform for rent, repairs and real time communication.*

<img width="947" height="473" alt="image" src="https://github.com/user-attachments/assets/fb7ac417-000c-4746-8819-0876830a2cfc" />




RentConnect brings invoices, **owner-verified rent payments**, maintenance requests and live chat into one place, so tenants and landlords spend less time chasing each other and have a clear record when questions come up. Free and open source.

<!-- Update these two links after you redeploy the new version. -->
## Live 🔗

[**Frontend Site 💻**](https://rent-connect-kappa.vercel.app/) · [**Backend API ⚙️**](https://rentconnect-backend-mmka.onrender.com/) · API docs: `/api-docs`

| Landing page | Sign in (Tenant · Owner · Admin) |
|---|---|
| ![Landing page](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/landing-top.png)| ![Sign in](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/login.png) |
| **Owner dashboard** | **Reviewing a payment claim** |
| ![Owner dashboard](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/owner-dashboard.png) | ![Payment review](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/owner-invoice-review.png) |
| **Live chat** | **Tenant dashboard** |
| ![Chat](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/owner-chat-open.png) | ![Tenant dashboard](https://github.com/mrpawarGit/RentConnect/blob/main/frontend-rentConnect/docs/screenshots/tenant-dashboard.png) |

---

## 👥 Available Roles

RentConnect has three roles. What each person can see and do is enforced by the server on every request, not just hidden in the UI, so one user can never open another user's records.

| Role | Who they are | How the account is created |
|---|---|---|
| 🏠 **Tenant** | Someone renting a property | Signs up on the site (instant) |
| 🏢 **Property Owner** (landlord) | Someone who rents out properties | Requests access on the sign-up page; an admin approves it |
| 🛡️ **Admin** | Platform administrator | Created only by the backend seeder (`npm run seed:admin`) |

### 🏠 Tenant
**Responsible for:** paying rent on time, reporting problems, and keeping the landlord informed.

**Can**
- View their assigned property and the landlord's contact details.
- See all their invoices, due dates and payment history, and download invoice and receipt PDFs.
- **Submit a payment** (transaction reference and/or proof upload) for the owner to verify.
- **Request a delay** on an invoice, with a reason and a proposed new date.
- Create **maintenance requests** with category, urgency and photos. They can follow the timeline, add comments, and cancel a request while it is still pending.
- Chat in real time with their landlord (while the tenancy is active).
- Use their own dashboard, notifications, reports (rent, payments, maintenance) and profile.

**Cannot**
- Mark an invoice as paid. Only an owner or admin can verify a payment.
- See other tenants' data, or any property they aren't assigned to.
- Create properties, invoices, or approve anything.

### 🏢 Property Owner (Landlord)
**Responsible for:** managing their properties and tenants, issuing invoices, verifying payments and resolving maintenance.

**Can**
- **Properties:** create and edit them, add photos and amenities, set rent and automatic monthly invoicing, archive a property (history is always kept).
- **Tenants:** add registered tenants by email, remove them (their tenancy history is kept), and view each tenant's payment history.
- **Rent:** create and edit invoices, and **verify or reject payment claims** (a rejection needs a reason). They can also **approve or decline delay requests** and set a new due date.
- **Maintenance:** review requests on a board or list, change status, assign a technician, schedule work, add comments and resolution notes.
- Chat in real time with their tenants.
- Use their own dashboard, notifications, and reports with CSV, Excel and PDF export.

**Cannot**
- See another owner's properties, tenants or money records.
- Assign an admin or another landlord as a tenant.
- Access admin features, or create an owner account without admin approval.

### 🛡️ Admin
**Responsible for:** keeping the platform healthy, safe and accountable.

**Can**
- **Users:** search and filter, create tenant or owner accounts, edit details, suspend, restore or deactivate accounts, and change a role between tenant and owner.
- **Owner requests:** review and approve or reject them. Approving creates the owner account with a one-time temporary password.
- **Oversight:** view all properties (and activate or deactivate them), invoices, payments and maintenance requests.
- **Rent corrections:** verify or reject payments, and make invoice corrections that require a written reason and are recorded in the audit log.
- Read the **audit log** (who did what, and when), the platform dashboard and platform-wide reports.

**Cannot**
- Create another admin through the app (admins come from the seeder only).
- Suspend or change their own account, or suspend or demote the **last active admin**.
- Change maintenance requests or join tenant–landlord chats (admins have read-only access to maintenance).

### 🔒 Rules that apply to everyone
- Public sign-up can only create **tenants**, so nobody can grant themselves elevated access.
- Users only see **their own data**. Requests for other people's records return "not found".
- Suspended or deactivated accounts are signed out immediately, including live chat connections.
- Seeded and admin-created accounts must **change their temporary password** at first sign-in.
- Sensitive actions (role changes, suspensions, payment verification, invoice corrections) are recorded in the audit log.

For the full permission-by-permission breakdown, see [`backend/docs/AUTHORIZATION_MATRIX.md`](https://github.com/mrpawarGit/RentConnect/blob/main/backend/docs/AUTHORIZATION_MATRIX.md).

---

## ⚙️ Tech Stack

- **Frontend:** React 18 + Vite, React Router, TanStack Query, Tailwind CSS (light theme), React Hook Form + Zod, Recharts, Socket.IO client
- **Backend:** Node.js + Express, MongoDB (Mongoose), JWT access + rotating refresh tokens, Socket.IO, Multer (local uploads), node-cron, Joi, Helmet, Winston, Swagger/OpenAPI
- **Quality:** Jest + Supertest on MongoDB Memory Server (backend), Vitest + Testing Library (frontend), ESLint, Prettier, GitHub Actions, Docker
- **Dev ports:** frontend `:3000`, backend `:5000`

---

## ✨ Key Features

### For everyone
- **Landing page** that explains the product, with role-based sign-in (Tenant, Property owner, Admin) and sign-up.
- **Real-time chat** between tenant and landlord: delivery and read receipts, typing indicator, online presence, image/PDF attachments, history with infinite scroll.
- **Notifications:** live bell, persistent history, deep links to the related invoice, request or conversation.
- **Dashboards with real numbers** (calculated from the database, scoped to you) and **reports** that export to **CSV, Excel and PDF**.
- Fully responsive, keyboard accessible, and secure by default.

### 🏠 Tenants
- Dashboard with next-rent countdown, outstanding balance, landlord contact and recent activity.
- **Rent & invoices:** submit a payment (reference and/or proof upload), **request a delay**, download invoice and receipt PDFs. Tenants can never mark rent paid themselves; an owner has to verify it.
- **Maintenance requests** with category, urgency, photos, a status timeline, comments, and cancel while pending.

### 🏢 Property owners
- Dashboard with a "needs your attention" strip (payments to verify, delay requests, overdue invoices, new repairs).
- **Properties:** create/edit, photos, amenities, automatic monthly invoicing settings, archive instead of delete so history is never lost.
- **Tenants:** add by email, tenancy history, per-tenant payment history.
- **Invoices:** create manually or generate automatically each month; **verify or reject** payment claims (reject needs a reason); approve or decline delay requests with a new due date.
- **Maintenance:** Kanban board or list; assign a technician, schedule, update status, add resolution notes.

### 🛡️ Administrators
- Platform dashboard, user management (search, create, edit, suspend/restore, change role), **owner access request approval**, audit log, and read-only views of all properties, invoices, payments and maintenance. Admins can make audited corrections to invoices.
- The last active admin can never be suspended or demoted.

### How owner accounts are created
Public sign-up creates **tenants only**. A prospective owner picks *"I'm a property owner"* and submits an access request; an admin approves it, which creates the owner account with a one-time temporary password (the owner must change it at first login). Admin accounts are created only by the seeder.

---

## 🚀 Quick Start

### 1) Prerequisites
- Node.js 18+ (20 recommended) and npm
- MongoDB (local, Docker, or Atlas)

### 2) Clone & install
```bash
git clone https://github.com/mrpawarGit/RentConnect.git
cd RentConnect

# Backend
cd backend && npm install

# Frontend (separate terminal)
cd ../frontend && npm install
```

### 3) Configure environment

**`backend/.env`** (copy from `backend/.env.example`):
```ini
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/rentconnect

# REQUIRED. Generate one:  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=

# Browser origin(s) allowed by CORS (comma separated)
CLIENT_URL=http://localhost:3000

# Used only by `npm run seed:admin`
ADMIN_NAME=System Admin
ADMIN_EMAIL=admin@email.com
ADMIN_PASSWORD=123456
```
The server validates its configuration on start and refuses to boot if something required is missing. See `backend/.env.example` for every option (token lifetimes, upload limits, cron schedules, rate limits, timezone).

**`frontend/.env`** (copy from `frontend/.env.example`):
```ini
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
```

> ⚠️ The frontend must run on the origin listed in the backend's `CLIENT_URL` (default `http://localhost:3000`), otherwise the browser blocks requests (CORS).

### 4) Create the admin and run
```bash
# Terminal A: backend
cd backend
npm run seed:admin     # idempotent; admin@email.com / 123456, must change password at first login
npm run dev            # http://localhost:5000  (Swagger: /api-docs)

# Terminal B: frontend
cd frontend
npm run dev            # http://localhost:3000
```

Open **http://localhost:3000** and sign in through the **Admin** portal.

### First-time walkthrough
1. **Admin** signs in and sets a new password.
2. A visitor chooses **Sign up → I'm a property owner** and sends a request. The admin opens **Owner requests → Approve** and passes the temporary password to the owner.
3. The **owner** signs in, sets a password and adds a property.
4. A **tenant** signs up (instant). The owner adds the tenant to the property by email and creates an invoice.
5. The tenant submits a payment; the owner **verifies** it and a PDF receipt is issued.

### Docker (optional)
```bash
export JWT_SECRET=$(openssl rand -hex 48)
docker compose up --build        # frontend :3000, API :5000, MongoDB replica set
docker compose exec backend npm run seed:admin
```
In production mode the seeder refuses the weak default password; set a strong `ADMIN_PASSWORD` first.

---

## 🧭 Project Structure

```
RentConnect/
├─ docker-compose.yml          # MongoDB (replica set) + backend + frontend
├─ backend/
│  ├─ server.js · app.js
│  ├─ config/                  # env validation, db, cors, permissions matrix
│  ├─ routes/ · controllers/   # thin HTTP layer (/api/v1/*)
│  ├─ services/                # business rules, ownership scoping, notifications, audit
│  ├─ models/                  # User, Property, Tenancy, RentInvoice, Payment, MaintenanceRequest,
│  │                           # Thread, Message, Notification, OwnerRequest, AuditLog, RefreshToken, …
│  ├─ middleware/ · validators/
│  ├─ sockets/                 # JWT socket auth, chat, presence, notifications
│  ├─ jobs/                    # invoice generation, overdue detection, reminders, cleanup
│  ├─ seeders/adminSeeder.js · scripts/migrateLegacy.js
│  ├─ docs/                    # Authorization matrix, DB design, Socket docs, API migration
│  └─ tests/                   # unit + integration
└─ frontend/
   ├─ src/
   │  ├─ api/                  # axios client with single-flight token refresh, error normalising
   │  ├─ context/              # Auth, Socket (real-time → query cache), Toast
   │  ├─ components/           # ui kit, layout (app shell, guards), charts, forms
   │  ├─ hooks/ · lib/
   │  └─ pages/                # public/ · admin/ · landlord/ · tenant/ · shared/
   └─ docs/screenshots/
```

---

## 🔐 Authentication & Roles

- **Roles:** `admin`, `landlord` (property owner), `tenant`. Permissions live in one matrix (`backend/config/permissions.js`); ownership is enforced in every query, so users only ever see their own records (documented in `backend/docs/AUTHORIZATION_MATRIX.md`).
- **Tokens:** short-lived access JWT (15 min) + **rotating, hashed refresh tokens** with reuse detection. In the browser the access token lives in memory only; the refresh token is in `sessionStorage` (or `localStorage` with "Remember me").
- **Forced password change** for the seeded admin and any account created by an admin.
- Passwords: 8–72 characters with a letter and a number; bcrypt-hashed; reset links are single-use and expire.

---

## 📡 REST API (overview)

Base URL `/api/v1`. Full interactive documentation at **`/api-docs`** (Swagger UI), generated from the same validation schemas the routes use.

| Area | Examples |
|---|---|
| **Auth** | `POST /auth/register` (tenants only) · `/auth/login` · `/auth/refresh` · `/auth/logout` · `/auth/change-password` · `/auth/forgot-password` · `/auth/reset-password` · `/auth/owner-requests` |
| **Admin** | `/admin/users` · `/admin/owner-requests` (+ `approve` / `reject`) · `/admin/properties` · `/admin/invoices` · `/admin/payments` · `/admin/maintenance` · `/admin/audit-logs` |
| **Properties & tenants** | `/properties` · `/properties/:id/tenants` · `/properties/:id/images` · `/tenants` |
| **Rent** | `/invoices` · `/invoices/:id/payment-claims` · `/verify-payment` · `/reject-payment` · `/delay-requests` · `/approve-delay` · `/reject-delay` · `/invoices/:id/document` (PDF) · `/payments` |
| **Maintenance** | `/maintenance` · `/maintenance/:id/status` · `/comments` · `/assign` |
| **Chat & notifications** | `/chat/threads` · `/chat/threads/:id/messages` · `/notifications` |
| **Insights** | `/dashboard/{admin,landlord,tenant}` · `/reports/{rent,overdue,occupancy,maintenance,payments}?format=json\|csv\|xlsx\|pdf` |
| **Files** | `/files/:kind/:filename` (private uploads, only for the people involved) |

The original pre-v1 routes under `/api/*` still work as compatibility aliases; see `backend/docs/API_MIGRATION.md` for the few intentional behaviour changes (for example, "mark paid" now files a claim that an owner must verify).

---

## 🔌 Real-Time Events (Socket.IO)

Connect with `io(url, { auth: { token: accessToken } })`; the server verifies the JWT and the live account status. Identity always comes from the token, never from the payload.

- **Client → server:** `thread:join`, `thread:opened`, `message:send` (ack, idempotent via `clientMessageId`), `message:read`, `message:read:bulk`, `typing`, `presence:query`, `notification:read`
- **Server → client:** `message:new`, `message:delivered`, `message:read`, `message:read:bulk`, `typing`, `user:online` / `user:offline` / `presence:update`, `notification:new`, `notification:count`
- Joining a thread room is refused unless you belong to the thread. Sending is limited to 20 messages / 10 s per socket.

Every event, payload and acknowledgment is documented in `backend/docs/SOCKET_DOCUMENTATION.md`.

---

## 🤖 Background Jobs

`node-cron` jobs (all configurable, timezone via `JOB_TIMEZONE`): monthly invoice generation, overdue detection, rent-due and maintenance reminders, and cleanup of expired tokens and old notifications. A MongoDB-based lock makes sure each run happens **once**, even with several server instances, and failed runs are retried.

---

## 🧪 Scripts & Testing

**Backend**
```bash
npm run dev          # nodemon
npm start            # node server.js
npm run seed:admin   # create the initial admin (idempotent)
npm run migrate      # upgrade a database created by the old version (back up first!)
npm test             # Jest + Supertest, in-memory MongoDB
npm run lint
```
**Frontend**
```bash
npm run dev          # Vite on :3000
npm run build        # production build
npm run preview
npm test             # Vitest + Testing Library
npm run lint
```
Tests cover authentication and token rotation, authorization (including cross-user access attempts), the payment verification flow, chat and socket security, jobs, uploads, and the frontend's token-refresh logic and sign-in/sign-up rules.

---

## 🛡️ Security

- Helmet, CORS allow-list, rate limiting (stricter on auth), request size limits, input validation that strips unknown fields (no mass-assignment).
- Owners only see their properties, tenants only their own data; other people's records return `404`.
- Uploads are validated by type, size **and file content**, saved under random names; private files (payment proofs, repair photos, chat attachments) are served only to the people involved.
- Sensitive actions are written to an audit log; passwords, tokens and secrets are never logged or returned.
- Rotate `JWT_SECRET` and use a strong admin password in production. Serve everything over HTTPS.

---

## ☁️ Deployment Notes (Vercel + Render)

- **Frontend (Vercel):** set `VITE_API_URL` and `VITE_SOCKET_URL` to your backend's public URL. Because this is a single-page app, add a rewrite so deep links work:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
  ```
- **Backend (Render):** set `NODE_ENV=production`, `MONGO_URI`, a 32+ character `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), and `TRUST_PROXY=1`. Run `npm run seed:admin` once with a strong `ADMIN_PASSWORD`.
- ⚠️ **Uploads are stored on local disk.** On Render's free tier the filesystem is wiped on every deploy and restart, so uploaded photos and proofs would disappear. Attach a persistent disk and set `UPLOAD_DIR` to it.
- ⚠️ **Free instances that sleep** can miss scheduled jobs (invoice generation, reminders). Use an always-on instance if you rely on them.
- Running more than one backend instance: REST and jobs are safe, but Socket.IO presence is per instance (see `backend/README.md`).

---

## 🗺️ Roadmap

- Email delivery (password reset, owner approval, reminders) via your own SMTP server
- Appointment-slot scheduling for repairs and calendar (ICS) export
- Multi-language UI
- Web push notifications
- S3-compatible storage option for uploads

---

## 🙌 Credits

Built by using React, Vite, Tailwind, Express, MongoDB and Socket.IO.
