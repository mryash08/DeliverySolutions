# AluTrack — Aluminium Order & Processing Management

A B2B web app that connects **Window Makers**, **Aluminium Suppliers** and **Colour / Anodizing / Powder Coating
parties**, with a **Super Admin**. A window maker enters a bill-style order (Item + Size mm + Length ft + Pieces),
splits it across suppliers, and the colour party collects, processes and delivers the material. Every quantity is
reconciled from order to delivery, and every step is recorded in the order's history.

**Stack:** Next.js 16 (App Router, Server Actions, Route Handlers) · TypeScript · Tailwind CSS v4 · shadcn/ui-style
components (Radix) · Lucide · TanStack Table · Zod · React Hook Form · Supabase (Postgres, Auth, Storage, RLS) ·
Vercel.

See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for what is built, what is tested and what needs
credentials.

---

## 1. Workflow

1. **Window maker** creates an order. Lines are entered like a paper bill: searchable item, size (mm, only sizes
   mapped to that item), length (feet) and pieces (Nug). Each line is its own record, even for the same item and size.
   The editor shows live totals and an item-wise summary. It supports keyboard entry (Enter / ↑ ↓) and Excel paste, and
   saves drafts automatically. Photos or PDFs of the handwritten bill are optional.
2. **Submit** with one colour party, then **allocate** each line to one or more suppliers, or to the window maker's own
   workshop stock. Over-allocation is rejected in the database inside a row-locked transaction.
3. **Suppliers** see only their own allocations. Each one accepts, partially accepts (with a quantity) or rejects
   (with a reason), can add a rate, and marks material ready (cumulatively). Rejected or unconfirmed quantity can be
   **reallocated** or **short closed** by the window maker.
4. **Pickups** run in batches per source: a supplier warehouse or the window maker's workshop. The colour party (or
   window maker) schedules a batch and assigns a driver. Pickup is confirmed with a **6-digit code** that only the
   source company can see. The source company can also confirm without a code. Short pickups leave the rest
   available for another batch. Receipt at the colour unit can be partial.
5. **Processing:** the colour party starts processing (type and colour), then records completed and damaged pieces in
   rounds, with a remark required for damage. Damaged pieces can go back for rework. Finished pieces are then marked
   ready.
6. **Dispatch and delivery:** the colour party dispatches ready pieces. Delivery is confirmed by the window maker, or by
   the driver with the window maker's **delivery code**. The window maker then closes the order (**Completed**).

Order status is **derived from quantities** in the database: an order cannot show "Delivered" or "Completed" while
pieces are pending. Manual transitions are limited to submit, hold/resume, cancel and DELIVERED → COMPLETED. Each
transition records who made it, when, and any remarks.

## 2. Project layout

```
src/
  app/                      routes (App Router)
    (auth)/                 login, signup (company registration), password reset
    admin/ window-maker/ supplier/ colour-party/   role areas (layouts enforce the role server-side)
    api/attachments/[id]    signed-URL redirect for private files (after an RLS check)
    api/reports/[report]    CSV export
  components/
    ui/                     base components (button, dialog, table, …)
    layout/                 app shell, sidebar, mobile nav
    orders/                 order entry form, uploads, order detail panels
    lists/ admin/ reports/ notifications/ profile/ shared/ tables/
  features/<module>/        server actions (actions.ts) and queries (queries.ts)
  lib/                      supabase clients, auth/session, validations (zod), utils
  proxy.ts                  session refresh + auth redirect (Next 16 "proxy", formerly middleware)
supabase/
  migrations/               schema, RLS, workflow functions, views, storage bucket
  seeds/                    DEMO catalogue and DEMO accounts (local only)
  tests/workflow_test.sql   end-to-end database test (runs in a rolled-back transaction)
e2e/                        browser test of the full workflow (Playwright)
```

### Security model

- **Supabase Auth** for sign-in. `src/proxy.ts` refreshes sessions and every role layout calls `requireRole()`.
- **RLS on every table.** The browser and server use the user's session (publishable key). Most tables are
  *select-only* for users.
- **All workflow writes go through `SECURITY DEFINER` Postgres functions** (`public.*` RPCs). These check the caller's
  company and role, lock rows, validate quantities and status transitions, write history and audit rows, and send
  notifications, all in one transaction. Helpers live in the non-exposed `app_private` schema.
- **Supplier privacy:** suppliers can read only their own allocations, lines, rates and pickups. Rates are visible
  only to the supplier and the window maker.
- **Idempotency keys** on order creation, allocation, pickups, processing output and dispatch protect against double
  submits.
- **Files** live in a **private** bucket (`order-files`) with no storage policies. The browser uploads to a short-lived
  signed URL for a server-chosen path. The server then checks size, MIME type and magic bytes before registering the
  file. Downloads go through `/api/attachments/[id]`, which checks visibility under RLS and redirects to a 60-second
  signed URL.
- Zod validates every server action input. The secret key is used only in server code (`server-only`).

## 3. Local development

Requirements: Node 20+, Docker (for the local Supabase stack).

```bash
npm install
```

```bash
npx supabase start
```

`supabase start` prints the local API URL and keys. Create `.env.local` from `.env.example`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<Publishable key printed by supabase start>
SUPABASE_SECRET_KEY=<Secret key printed by supabase start>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

```bash
npm run db:reset
```

```bash
npm run dev
```

`db:reset` applies all migrations and loads the **DEMO** seeds. Open http://localhost:3000 and sign in with a demo
account. The password for all of them is `Demo@12345`:

| E-mail                 | Role                                  |
| ---------------------- | ------------------------------------- |
| `admin@demo.local`     | Super Admin                           |
| `maker@demo.local`     | Window Maker (Demo Window Works)      |
| `supplier1@demo.local` | Supplier (Demo Aluminium Supplier A)  |
| `supplier2@demo.local` | Supplier (Demo Aluminium Supplier B)  |
| `colour@demo.local`    | Colour Party (Demo Anodizing & Coating) |

The demo catalogue items and sizes are labelled **DEMO**. Replace them in **Admin → Catalogue** with real section
names and sizes.

### Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:db
```

```bash
npm run test:e2e
```

- `npm test`: unit tests (calculations, Excel paste parsing, CSV, upload validation, schemas).
- `npm run test:db`: database workflow test against the local stack (requires `psql`).
- `npm run test:e2e`: browser test. It needs `npm run build && npm start` running, a freshly reset database and
  Playwright installed (`npm i -D playwright && npx playwright install chromium`).

After changing SQL, regenerate types with `npm run gen:types`.

## 4. Supabase (production) setup

1. Create a project at https://supabase.com.
2. Link it and push the migrations:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
   `db push` applies **only migrations**. Demo accounts are never created in production. To start with the demo
   catalogue, run `supabase/seeds/01_catalogue_demo.sql` in the SQL editor, or add real items in **Admin → Catalogue**.
   Never run `02_demo_accounts.sql` on production.
3. In **Authentication → URL Configuration**:
   - set **Site URL** to your production URL, e.g. `https://your-app.vercel.app`;
   - add **Redirect URLs** `https://your-app.vercel.app/**` (and `http://localhost:3000/**` for local testing).
4. In **Authentication → Emails**, configure **custom SMTP** for real sign-up confirmation and password-reset
   e-mails. The built-in Supabase mailer is heavily rate-limited.
5. Copy the **Project URL**, **Publishable key** and **Secret key** from **Project Settings → API Keys**.
6. **Bootstrap the first Super Admin.** Sign up once through the app (the company fields can be anything; that company
   stays *pending*). Then run this in the SQL editor:
   ```sql
   update public.user_profiles set is_super_admin = true, is_active = true
   where email = 'you@yourcompany.com';
   ```
   Sign out and back in to reach **/admin**. From there you can approve companies and create users.

The `order-files` storage bucket (private, 10 MB, JPG/PNG/PDF) is created by the migrations.

## 5. Deploy to Vercel

1. Import the Git repository in Vercel (framework preset: Next.js).
2. Add the environment variables from `.env.example` for Production (and Preview if used):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL`.
3. Deploy. Then add the Vercel URL to the Supabase Site URL and Redirect URLs (step 4.3 above).

## 6. Onboarding companies

- Companies can **self-register** at `/signup`. They choose a company type, start as **Pending**, and appear on the
  admin dashboard for approval.
- Or the admin creates companies (**Admin → Companies**) and users (**Admin → Users**, which needs `SUPABASE_SECRET_KEY`).

## 7. Environment variables

| Variable | Where | Required for |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | everything |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | client + server | everything |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **server only** | file upload / preview / delete, admin user creation |
| `NEXT_PUBLIC_SITE_URL` | server | correct links in auth e-mails |
| `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `WHATSAPP_SENDER_ID` | server | future WhatsApp channel (not active in v1) |
