# API documentation

- **Interactive reference (every endpoint, role, request schema, query parameters, error codes):** `GET /api-docs` (Swagger UI) and `GET /api-docs.json`. Request schemas are generated from the same Joi validators the routes run, and a test fails if a route is added without documentation.
- Real-time: [SOCKET_DOCUMENTATION.md](SOCKET_DOCUMENTATION.md) · Permissions: [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md) · Data model: [DATABASE_DESIGN.md](DATABASE_DESIGN.md) · Old frontend: [API_MIGRATION.md](API_MIGRATION.md)

## Conventions

Base URL `/api/v1`. Auth: `Authorization: Bearer <accessToken>`.

```jsonc
// success
{ "success": true, "message": "Operation completed successfully", "data": {…}, "meta": { "page":1, "limit":20, "total":42, "totalPages":3 } }
// error
{ "success": false, "message": "Validation failed", "errors": [ { "field":"email", "location":"body", "message":"email must be a valid email" } ], "code": "TOKEN_EXPIRED" }
```

`meta` only on paginated lists; `code` only for machine-readable cases (`TOKEN_EXPIRED`, `PASSWORD_CHANGE_REQUIRED`).

| Status    | Meaning                                                                |
| --------- | ---------------------------------------------------------------------- |
| 400       | validation failed / malformed input                                    |
| 401       | missing, invalid or expired token; bad credentials                     |
| 403       | role not allowed, account suspended/inactive, password change required |
| 404       | not found **or not visible to you**                                    |
| 409       | state conflict (duplicate, already processed, has active tenants…)     |
| 413 / 429 | body or file too large / rate limited                                  |
| 422       | business rule (e.g. last admin, landlord as tenant)                    |

**Pagination / sorting / filtering:** `?page=1&limit=20&sort=-createdAt` (sort fields are whitelisted per resource) plus resource filters (`status`, `q`, `from`/`to`, …).

## Typical flows

```text
Auth        register → login → (401 TOKEN_EXPIRED) → refresh → … → logout
Onboarding  admin POST /admin/users {role:landlord} → landlord logs in, changes password
Renting     landlord POST /properties → POST /properties/:id/tenants {email} → POST /invoices
Payment     tenant POST /invoices/:id/payment-claims → landlord POST /invoices/:id/verify-payment
            (or /reject-payment {reason}) → tenant gets notification + GET /invoices/:id/document?type=receipt
Delay       tenant POST /delay-requests → landlord POST /approve-delay | /reject-delay
Repairs     tenant POST /maintenance (multipart) → landlord PATCH /:id/status, POST /:id/assign, /comments
Chat        POST /chat/threads {otherUserId} → socket message:send  (or POST /chat/threads/:id/messages)
Reports     GET /reports/rent?from=&to=&format=json|csv|xlsx|pdf
```

## Passwords & tokens

Access JWT 15 min (`JWT_ACCESS_EXPIRES_IN`). Refresh token: opaque, stored only as a SHA-256 hash, **rotated on every use**; replaying an already-used token revokes the whole chain. Password reset: single-use, 30-minute, hashed token; response is identical whether or not the email exists. In development the link is readable at `GET /api/v1/dev/mailbox` (route doesn't exist when `NODE_ENV=production`, and tokens are never logged or returned).

## Uploads

Multipart; ≤ `MAX_FILE_SIZE` (5 MB); JPEG/PNG/WebP (+PDF for payment proofs/chat); extension + MIME + **magic-byte** validated; random server-side filenames. Property/profile images are public under `/uploads/…`; maintenance photos, payment proofs and chat files are private and served by `GET /api/v1/files/:kind/:filename` only to parties of the owning record.
