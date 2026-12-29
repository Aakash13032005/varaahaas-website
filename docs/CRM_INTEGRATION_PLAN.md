# Salon CRM upgrade: integration plan

One application: the existing Varaahaas site, with the admin area rebuilt as a CRM.
Branch: `feature/crm-upgrade`. `main` and the live deployment stay untouched until you approve a merge.

## What exists today
- Next.js 15.5 (JavaScript), plain CSS, Supabase used from the browser only.
- Public: home, services (prices written in the code), booking, private booking-status link.
- Admin: bookings (accept / reject / suggest slot, WhatsApp, status link), opening hours,
  blocked dates, team (owner / staff), audit log, forgot and reset password.
- Database (from the SQL files in the repo): `bookings`, `business_hours`, `blocked_dates`,
  `admin_members`, `admin_audit_log`, and booking / team / audit functions.

## Reused
| Existing | Becomes |
| --- | --- |
| `bookings` | The single appointment table for public and admin bookings (new columns added) |
| `admin_members` | Users and roles. `owner` = Super Admin, `staff` = Admin / Employee. Adds permissions and branch |
| `admin_audit_log` | Audit Logs, now also written by database triggers |
| `business_hours`, `blocked_dates` | Availability page under Appointments |
| Supabase Auth accounts | Same logins and passwords |
| WhatsApp messages, status links, password reset | Kept as they are |

## Added
Tables: customers, employees, service categories, services, appointment services, invoices,
invoice items, payments, enquiries, feedback, products, vendors, stock entries, expenses,
branches, salon settings. All additive; no table is dropped, renamed or emptied.

Sidebar: Dashboard, Enquiry, Appointments, Billing, Clients, Feedbacks, Products (Current Stock,
Product List, Add Stock, Vendors, Use in Salon), Reports, Services, Staff, Inventory
(movements, corrections, low stock over the same product data), Expenses, Branches,
User Management (replaces Team), Audit Logs, Settings.

The modules come from the tested prototype, adapted to this database, restyled in light purple,
with product categories and vendors added.

## Conflicts and risks found
1. **Security gap, live now.** `schema.sql` lets anonymous visitors insert into `bookings`
   directly; no later script removes it. Reproduced on a local copy: a booking was accepted for a
   closed day at 3 a.m. It skips hours, blocked dates and double-booking checks. The website itself
   books through a function, so the direct-insert rule can be removed without affecting it.
2. **Critical Next.js advisory** on the current version. Fix: upgrade to 15.5.31 (patch release).
3. **Slot capacity.** The public site allows one booking per time slot for the whole salon.
   With several employees you may want one per free employee. Kept as is unless you say otherwise.
4. **Booking services are groups** ("Hair", "Skin"), not priced services. Old bookings keep that
   text; staff pick exact services when accepting or billing.
5. **Statuses.** `Pending`, `Accepted`, `Rejected`, `New Slot Suggested` stay. `Checked In`,
   `In Progress`, `Completed`, `No Show`, `Cancelled` are added; the public status page needs
   wording for them.
6. **Logins move to secure cookies** so the server can check permissions (needed for exports,
   invoices and creating staff accounts). Same accounts; admins sign in once more.
7. **One new server-only setting** in Vercel, `SUPABASE_SERVICE_ROLE_KEY`, only to create and
   disable staff logins.
8. **Admin permissions tighten.** Today any active staff member can edit and delete all bookings.
   Existing staff will start with appointment access only; the owner grants the rest.
9. **Preview deployments may use the live database** (the deploy guide suggests it). Check Vercel's
   Preview variables before this branch is pushed.
10. **The live database may differ from the SQL files.** Run `docs/inspect-live-database.sql`
    before any migration is written for production. Take a backup before applying anything.

## Styling
The admin area gets its own root layout and stylesheet, so the CRM theme cannot change the
public pages. Public files move into a route group; their addresses do not change.

## Stages
0. Hotfix on its own branch: items 1 and 2.
1. Inspect (done, except the live database).
2. New layout, light-purple theme, left sidebar.
3. Move existing bookings, availability, users and audit into it.
4. New modules. 5. Additive migrations, tested on a local copy built from your SQL.
6. Connect real data. 7. Reports and exports. 8. Retest the public site.
9. Permission tests. 10. Full local test. 11. Backup, migrate, merge, deploy.

Each stage ends with a build and tests.
