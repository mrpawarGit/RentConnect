# RentConnect Frontend

React 18 + Vite single-page app for the [RentConnect backend](../backend). Light, modern UI; tenants, property owners and administrators each get their own dashboard.

| Landing                                        | Sign in                                              |
| ---------------------------------------------- | ---------------------------------------------------- |
| ![Landing](docs/screenshots/landing-top.png)   | ![Login](docs/screenshots/login.png)                 |
| **Owner dashboard**                            | **Payment review**                                   |
| ![Owner](docs/screenshots/owner-dashboard.png) | ![Review](docs/screenshots/owner-invoice-review.png) |
| **Live chat**                                  | **Tenant dashboard**                                 |
| ![Chat](docs/screenshots/owner-chat-open.png)  | ![Tenant](docs/screenshots/tenant-dashboard.png)     |

## Quick start

```bash
# 1) backend (see ../backend/README.md): MongoDB + `npm run seed:admin` + `npm run dev`  (port 5000)
# 2) frontend
npm install
cp .env.example .env      # VITE_API_URL / VITE_SOCKET_URL (defaults point at localhost:5000)
npm run dev               # http://localhost:3000
```

**Port 3000 matters:** the backend only accepts browser origins listed in its `CLIENT_URL` (default `http://localhost:3000`). If you change the port, change `CLIENT_URL` in the backend too, otherwise you'll see CORS errors.

## Signing in & roles

The sign-in page has three portals: **Tenant**, **Property owner**, **Admin**. You pick the portal you belong to; if the account's real role is different the app refuses and tells you which portal to use (and revokes the session it just created).

| Role           | How an account is created                                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tenant         | Self sign-up on `/register` (instant)                                                                                                                                                                                                |
| Property owner | `/register?role=owner` sends an **access request**. An admin approves it under _Owner requests_, which creates the account and shows a one-time temporary password to hand over. The owner must set a new password at first sign-in. |
| Admin          | Created only by the backend seeder (`npm run seed:admin`). Default dev login `admin@email.com` / `123456`, forced to change at first login.                                                                                          |

Owner approval (instead of open landlord sign-up) is deliberate: the backend only lets the public create tenants, so nobody can grant themselves access to other people's money records.

## Scripts

|                                                                     |                                                                                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `preview`                                 | develop / production build / serve the build                                      |
| `npm run lint` / `npm test`                                         | ESLint / Vitest (+ Testing Library)                                               |
| `RC_INTEGRATION=1 npx vitest run src/test/real.integration.test.js` | also exercise token refresh against a **running** backend (needs the demo tenant) |

## Features by role

- **Public:** landing page (features, how it works, owners vs tenants, security, FAQ), tenant sign-up, owner access request, forgot/reset password.
- **Tenant:** dashboard with next-rent countdown · invoices (submit payment with reference/proof, request delay, download invoice & receipt PDFs) · payment history · maintenance requests with photos, timeline, comments, cancel · live chat with the landlord · notifications · reports & exports · profile/security.
- **Owner:** dashboard with "needs your attention" actions · properties (create/edit, photos, amenities, automatic-invoicing settings, archive) · tenants (add by email, tenancy history) · invoices (create, edit, **verify/reject payments**, **approve/decline delays**) · maintenance board + list, assign, status, resolve · chat · reports & CSV/Excel/PDF exports.
- **Admin:** platform dashboard · owner-request approval · users (search/filter, create, edit, suspend/restore/deactivate, change role) · properties, invoices (audited corrections), payments, maintenance (read-only) · audit log · reports.

## How it talks to the backend

- **Auth/session** (`src/api/client.js`, `src/lib/session.js`): access token lives in memory only; the refresh token is in `sessionStorage`, or `localStorage` if "Remember me" is ticked. _Trade-off:_ `localStorage` survives restarts and is shared across tabs but is readable by any injected script; the default is the safer choice. Expired tokens trigger **one** shared refresh no matter how many requests failed together (refresh tokens are single-use server-side); tabs coordinate with a Web Lock + `BroadcastChannel`.
- **Forced password change:** accounts flagged `mustChangePassword` are routed to a screen they cannot skip.
- **Private files** (payment proofs, repair photos, chat attachments, PDFs) need the Authorization header, so they are fetched as blobs (`useAuthedObjectUrl`, `downloadFile`).
- **Real time** (`src/context/SocketContext.jsx`): one socket per tab; events update the TanStack Query cache (messages, delivery/read ticks, typing, presence, notifications). Optimistic sends carry a `clientMessageId` so retries never duplicate.
- **URL state:** filters/pages live in the query string, so lists are shareable and Back works.

## Docker

```bash
docker build -t rentconnect-frontend --build-arg VITE_API_URL=https://api.example.com/api/v1 --build-arg VITE_SOCKET_URL=https://api.example.com .
```

`VITE_*` values are baked in at build time. nginx serves the SPA with a fallback to `index.html`, long-cache for hashed assets and security headers. Tighten the `connect-src`/`img-src` CSP in `nginx.conf` to your API origin for production. A full-stack `docker-compose.yml` (MongoDB replica set + backend + frontend) is in the parent folder.

## Accessibility & responsiveness

Semantic landmarks and a skip link, labelled form controls with `aria-invalid`/`aria-describedby`, focus-trapped dialogs, keyboard-operable menus, `prefers-reduced-motion` respected. Layouts were checked at phone (390px), tablet and desktop widths; no page scrolls horizontally on a phone.

## Troubleshooting

| Symptom                       | Fix                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Network/CORS errors           | Backend `CLIENT_URL` must equal the exact origin you open (scheme + host + port)                        |
| Kicked to login repeatedly    | Backend clock/`JWT_SECRET` changed, or the refresh token was used elsewhere (single-use). Sign in again |
| Chat shows "Reconnecting…"    | Check `VITE_SOCKET_URL` and that the backend allows WebSocket upgrades through your proxy               |
| Photos/proofs don't show      | They are private; they load only while signed in as a party to the record                               |
| Rate-limit message at sign-in | Backend limits auth endpoints (default 20 / 15 min per IP)                                              |

## Not included / known limits

- No email: password-reset links are visible only in development (a panel on _Forgot password_, removed from production builds).
- The UI is English-only (strings are kept in components for easy i18n later).
- Light theme only.
