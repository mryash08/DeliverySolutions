# Implementation status

Last updated: 2026-12-12. Legend: ✅ built and verified · 🟡 built, verified only partly (see notes) · ⏳ not built
(future).

## How this was verified

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | ✅ no errors |
| Lint | `npm run lint` | ✅ no errors or warnings |
| Unit tests | `npm test` | ✅ 19 tests (calculations, Excel paste, CSV escaping, upload signatures, Zod schemas) |
| Database workflow test | `npm run test:db` | ✅ ~70 assertions on a real local Postgres, covering the full lifecycle, supplier privacy, over-allocation, OTP and reconciliation |
| Production build | `npm run build` | ✅ all routes compile |
| Browser end-to-end | `npm run test:e2e` | ✅ the full workflow below, run in Chromium against a local Supabase stack, across 4 logins |
| Page smoke test | (script during development) | ✅ every role page returns 200 with no client errors. Cross-role access (supplier → `/admin`) redirects. |

The browser E2E run covers these steps in order:

1. **Order entry and allocation:**
   - The window maker creates an order. Four lines come from an Excel paste and a fifth is typed with the keyboard.
   - Live totals are 27 pcs and the draft auto-saves. A bill photo is uploaded to private storage, then the order is
     submitted.
   - Line 1 is split between two suppliers, and own stock is used for another line. The UI then hides "Allocate"
     because nothing is left.
2. **Supplier responses:**
   - Supplier B sees only its line and rejects it with a reason.
   - Supplier A accepts all its lines.
   - The window maker reallocates the rejected piece, and supplier A accepts it and marks everything ready.
3. **Pickups:**
   - The colour party schedules a supplier pickup.
   - A wrong OTP is rejected; the right OTP (visible only to the supplier) is accepted, with the pickup one piece
     short.
   - A remainder batch and a workshop batch follow, each confirmed by its source company without a code.
   - Receipts are recorded, and the order becomes Material Received.
4. **Processing and delivery:**
   - Processing starts, and output is recorded with 1 damaged piece and a remark. That piece is reworked and finished.
   - The pieces are marked ready and dispatched.
   - The driver confirms delivery with the window maker's code, and the window maker marks the order Completed.
5. **Checks after completion:**
   - The history shows every step with actor and time.
   - The reconciliation report and its CSV download match the recorded quantities.
   - Supplier B still cannot see supplier A.
   - The mobile layout (iPhone 13) was checked.

## Feature checklist

### Core workflow (top priority)

| Feature | Status | Notes |
| --- | --- | --- |
| Bill-style order entry (Item + mm + feet + pieces), separate records per line | ✅ | `src/components/orders/order-entry-form.tsx` |
| Searchable item dropdown; size limited to the item's mapped sizes | ✅ | Unmapped sizes are also rejected in SQL |
| Running feet, totals, item-wise summary | ✅ | |
| Keyboard navigation (Enter / ↑ ↓, type-to-search) | ✅ | |
| Copy/paste from Excel (dialog with preview + direct paste into the grid) | ✅ | Unknown items or sizes are flagged, never guessed |
| Draft auto-save (server) + local backup of unsaved rows | ✅ | Incomplete rows stay in the browser until complete |
| Handwritten bill upload (JPG/PNG/PDF, multiple, optional, private) | ✅ | Needs `SUPABASE_SECRET_KEY` |
| Allocation to multiple suppliers / own stock; no over-allocation (row lock) | ✅ | |
| Supplier accept / partial / reject with reason; rate capture | ✅ | |
| Reallocation, withdraw allocation, short close | ✅ | Full allocation event history kept |
| Supplier marks material ready (cumulative) | ✅ | |
| Pickup batches (supplier warehouse / workshop), driver assignment, OTP, partial pickup, partial receipt | ✅ | Material owner stored per pickup line, separately from source |
| Pickup / receipt photos | ✅ | Upload is available on each batch |
| Processing: type, colour, start, completed / damaged in rounds, rework, ready | ✅ | |
| Dispatch and delivery with OTP; completion only when fully delivered | ✅ | Order status is derived from quantities |
| Hold / resume / cancel (cancel blocked after pickup) | ✅ | |
| Status history with actor, company, time, remarks | ✅ | |
| Material movement ledger + reconciliation | ✅ | |

### Roles, dashboards and lists

| Feature | Status | Notes |
| --- | --- | --- |
| Admin: companies (approve / suspend / create / edit), users (create, assign, flags), catalogue + mapping matrix, all orders / allocations / pickups, audit logs, broadcast | ✅ | Pages render with real data. Approve, suspend, catalogue and broadcast actions were not exercised by the browser test. |
| Window maker dashboard + order views (draft / submitted / pickup / processing / ready / completed / delayed) | ✅ | |
| Supplier dashboard + allocation views (new 48 h / pending / accepted / rejected / ready) + pickup history | ✅ | |
| Colour party dashboard + order views + pickups (to collect / received) + delivery history | ✅ | |
| Search and filters: order number / company, status, date range, supplier, colour party, item, delayed | ✅ | URL-based, shareable |
| Self-registration of companies (pending approval) | 🟡 | Built. Verified at the database level (trigger creates the company and membership); not run in the browser. |
| Password reset | 🟡 | Built. Needs working e-mail (SMTP) to test end to end; not tested. |
| Profile (company details + own name/phone) | ✅ | Company edit is limited to owner / manager (enforced in SQL) |

### Reports and notifications

| Feature | Status | Notes |
| --- | --- | --- |
| Reports: pending pickup, pending processing, delayed, completed, reconciliation | ✅ | Live from quantities. HTML shows the first 500 rows; the CSV includes all rows. |
| CSV export (BOM, formula-injection safe) | ✅ | `/api/reports/[report]` |
| In-app notifications for workflow events + mark read | ✅ | Shown on page load / navigation (no live push) |
| WhatsApp notifications | ⏳ | Interface and outbox table are ready (`src/features/notifications/channels.ts`); nothing is sent in v1 |

### Security

| Feature | Status |
| --- | --- |
| Supabase Auth, session refresh in `proxy.ts`, role guards in every role layout | ✅ |
| RLS on all tables; writes only through checked `SECURITY DEFINER` functions | ✅ |
| Supplier isolation (allocations, lines, rates, history, files) | ✅ tested in the DB test and in the browser |
| Zod validation of every server action input | ✅ |
| Private bucket, signed upload URL, server-side size / MIME / magic-byte checks, short-lived signed downloads | ✅ |
| Idempotency keys / duplicate-click guard | ✅ |
| Audit log (admin-only) | ✅ |
| Security headers (frame deny, nosniff, referrer, permissions) | ✅ |

## Features that need external credentials or services

| Feature | What to set | Without it |
| --- | --- | --- |
| Everything | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | App cannot start |
| File upload, preview, download, delete | `SUPABASE_SECRET_KEY` (server only) | Upload shows "File storage is not configured…" |
| Admin "Create user" | `SUPABASE_SECRET_KEY` | Button disabled with an explanation; self sign-up still works |
| Sign-up confirmation and password-reset e-mails | Custom SMTP in Supabase → Authentication → Emails, and `NEXT_PUBLIC_SITE_URL` + redirect URLs | Supabase's built-in mailer (strict rate limits) |
| WhatsApp | `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `WHATSAPP_SENDER_ID` and a provider implementation | In-app notifications only |

## Not built yet / known limitations

- **OCR of handwritten bills:** not built. Planned as a reviewed suggestion: OCR text → parsed lines → the user
  reviews them in the same paste-preview dialog before anything is saved.
- **Payments / billing:** not built (by design for v1). Supplier rates are captured per allocation
  (`supplier_allocation_rates`), and movements and quantities are recorded, so invoices can be added later.
- **Live updates:** notifications and pages refresh on navigation or after actions; there is no realtime push.
- **Driver accounts:** the `DRIVER` member role exists, but there is no separate driver app. Drivers are named on
  pickups and dispatches, and confirmation uses OTP codes.
- **Scale:** dashboard counts read up to 20,000 orders per user and reports cap at 5,000–10,000 rows. If volumes grow
  beyond that, move these to SQL aggregate views.
- Demo catalogue entries are marked **DEMO** and must be replaced with real section names and sizes before go-live.
