# Database design (MongoDB / Mongoose)

All schemas use timestamps and validation. `*` = unique, `†` = partial index.

| Collection             | Purpose                                                                                                                   | Key indexes                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `users`                | accounts (`admin\|landlord\|tenant`, `status`, `mustChangePassword`, `lastLoginAt`, `passwordChangedAt`)                  | `email`*, `role+status+createdAt`, text(name)                                                       |
| `properties`           | rentable units; `tenants[]` = _current_ tenants (denormalised for the old frontend); `rentSettings` drives auto-invoicing | `landlord+status+createdAt`, `tenants`, text(title,address)                                         |
| `tenancies`            | **history** of who lived where (`active`/`ended`, start/end dates)                                                        | `property+tenant`* † (active only), `landlord+status`, `tenant+status`                              |
| `rentinvoices`         | one invoice per tenant, property and `billingMonth` ("YYYY-MM")                                                           | `tenant+property+billingMonth`* †, `invoiceNumber`*, `landlord+status+dueDate`, `status+dueDate`    |
| `payments`             | payment _claims_ and their verification                                                                                   | **one pending claim per invoice** `invoice`* † (status=pending), `landlord+status`, `tenant+paidAt` |
| `maintenancerequests`  | requests + `timeline[]` + `assignedTo` + `resolutionNotes`                                                                | `landlord+status`, `tenant`, `property`                                                             |
| `threads` / `messages` | one thread per tenant–landlord pair; messages carry `deliveredAt`/`readAt` and an optional idempotency key                | thread `tenant+landlord`_; message `thread+createdAt`, `thread+from+clientMessageId`_ †             |
| `notifications`        | persistent per-user notifications; `dedupeKey` makes reminders idempotent                                                 | `recipient+isRead+createdAt`, `dedupeKey`* †                                                        |
| `refreshtokens`        | **SHA-256 hashes** of opaque refresh tokens, `family` for reuse detection                                                 | `tokenHash`*, `user`, `family`, `expiresAt`                                                         |
| `passwordresettokens`  | hashed, single-use, expiring                                                                                              | `tokenHash`*, `expiresAt`                                                                           |
| `auditlogs`            | who did what to which entity (secrets scrubbed)                                                                           | `entityType+entityId+createdAt`, `actor`, `action`                                                  |
| `jobruns`              | job history **and distributed lock**                                                                                      | `job+runKey`* (TTL 90 days)                                                                         |

## Relationships

`User(landlord) 1—N Property`, `Property N—N User(tenant)` via `Tenancy`, `Property 1—N RentInvoice 1—N Payment`, `Property 1—N MaintenanceRequest`, `Thread = (tenant, landlord)`.

## Invoice status machine

`unpaid → pending_verification → paid` · claim rejected → back to `unpaid`/`overdue` · `unpaid|overdue → delayed` (request) → `unpaid|overdue` (approved with new due date / rejected) · `unpaid → overdue` (job, or lazily on read).

## History is never destroyed

Removing a tenant ends the `Tenancy` (adds `endDate`) but leaves invoices, payments, maintenance and messages intact. `DELETE /properties/:id` → **409** with active tenants or outstanding invoices; **archives** (`status: inactive`) when any history exists; hard-deletes only a property with no records at all.

## Transactions

`utils/transaction.js` detects a replica set / mongos and wraps multi-document operations (assign/remove tenant, claim, verify, reject) in a transaction. **On a standalone `mongod` transactions don't exist**; the same operations then run as ordered writes where every state change is an _atomic conditional update_ (`findOneAndUpdate({status:'pending'}…)`) plus unique indexes, so double-processing is still impossible; the worst case after a crash between two writes is a recoverable half-state (e.g. payment verified but invoice still `pending_verification`). `docker-compose.yml` starts MongoDB as a single-node replica set so transactions are on by default there. Both modes are exercised: the test-suite runs on a replica set, the manual end-to-end run on a standalone server.

## Money

Amounts are stored as JS numbers (2-decimal currency units). If you need multi-currency or fractional-cent maths, move to integer minor units; the schema is isolated enough to change.
