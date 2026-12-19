# Authorization matrix

Authorization has **two layers**, both enforced on the server:

1. **Role/permission** – `config/permissions.js` maps roles to permissions; routes use `authorize('perm')` / `requireRole([...])`. No controller hard-codes a role.
2. **Resource ownership** – services build a _scope filter_ from the authenticated user (`{landlord: me}`, `{tenant: me}`, thread membership, …) and put it **inside the database query**. A record outside the caller's scope is indistinguishable from a missing one (**404, not 403**), so ids of other people's records are never confirmed (no IDOR).

The caller's role and status are re-read from the database on every request, so a suspended user or a demoted role takes effect immediately (not when the JWT expires).

| Capability                                                 |                Admin                |                 Landlord                  |                                Tenant                                 |
| ---------------------------------------------------------- | :---------------------------------: | :---------------------------------------: | :-------------------------------------------------------------------: |
| Register publicly                                          |                  –                  |                     –                     | ✅ (only way a public account is created; role is forced to `tenant`) |
| Create landlord / tenant accounts                          |                 ✅                  |                    ❌                     |                                  ❌                                   |
| Request an owner (landlord) account                        |  public form, approved by an admin  |                     –                     |                                   –                                   |
| Approve / reject owner requests                            |                 ✅                  |                    ❌                     |                                  ❌                                   |
| Create admin accounts                                      |          ❌ (seeder only)           |                    ❌                     |                                  ❌                                   |
| View/search/filter all users, suspend/restore, change role |                 ✅                  |                    ❌                     |                                  ❌                                   |
| Audit logs, admin dashboard                                |                 ✅                  |                    ❌                     |                                  ❌                                   |
| Create property                                            |                 ❌                  |                    ✅                     |                                  ❌                                   |
| View properties                                            |                 all                 |                    own                    |                    assigned (no other-tenant data)                    |
| Update / archive property                                  | ❌ (admin may activate/deactivate)  |                    own                    |                                  ❌                                   |
| Assign / remove tenants                                    |                 ❌                  |       own properties; tenants only        |                                  ❌                                   |
| Create invoice                                             |                 ❌                  | own properties, actively assigned tenants |                                  ❌                                   |
| View invoices / payments                                   |                 all                 |              own properties               |                                  own                                  |
| Edit invoice                                               |  audited correction with `reason`   |  own, only while unpaid/overdue/delayed   |                                  ❌                                   |
| Submit payment claim / delay request                       |                 ❌                  |                    ❌                     |                             own invoices                              |
| Verify / reject payment claim                              |            ✅ (audited)             |                    own                    |                             ❌ **never**                              |
| Approve / reject delay                                     |                 ❌                  |                    own                    |                                  ❌                                   |
| Create maintenance request                                 |                 ❌                  |                    ❌                     |                          active tenancy only                          |
| View maintenance                                           |           all (read-only)           |              own properties               |                                  own                                  |
| Change status / assign / resolve                           |                 ❌                  |                    own                    |                   cancel own _pending_ request only                   |
| Comment on maintenance                                     |                 ❌                  |                    own                    |                                  own                                  |
| Chat                                                       |                 ❌                  |   with tenants of an **active** tenancy   |                with the landlord of an active tenancy                 |
| Notifications                                              |                 own                 |                    own                    |                                  own                                  |
| Dashboards                                                 |                admin                |                 landlord                  |                                tenant                                 |
| Reports / exports                                          | platform-wide (`?landlord=` filter) |                    own                    |             own rent/payments/maintenance (no occupancy)              |
| Download private file                                      |    maintenance + payment proofs     |           parties to the record           |                         parties to the record                         |

## Other protections

- **Last-admin guard** – the last _active_ admin can't be suspended, deactivated or demoted; nobody can suspend or re-role themselves.
- **Role changes** – blocked while a landlord owns properties or a tenant has an active tenancy; sessions are revoked on role change/suspension and live sockets are disconnected.
- **Mass assignment** – every validator strips unknown keys, so `role`, `landlord`, `status`, `amount` on a claim, `from`/`to` on a message etc. can't be injected.
- **Payments** – a tenant's claim is always `pending`; amount comes from the invoice; only landlord/admin can settle, and settlement is an atomic compare-and-set (concurrent verifies settle once).
