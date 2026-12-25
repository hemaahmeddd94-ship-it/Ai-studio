# AI Studio

AI Studio turns a plain-language request into a versioned internal tool. The generated interface is validated against a Zod `AppSpec` and rendered from an allowlisted component registry—model output is never executed as code or SQL.

Built by **Ibrahim Ahmed Ibrahim Eissa** · [GitHub](https://github.com/IbrahimAhmed94i) · [LinkedIn](https://www.linkedin.com/in/ibrahim-ahmed-a277a337b)

## What works today

- English UI with an Arabic/RTL home-screen toggle, responsive layout, light/dark themes, prompt examples, and a read-only guest demo.
- Email/password accounts and private projects.
- Google Gemini behind an `AppSpecProvider` interface. Structured model output is validated before it can be saved.
- App refinement previews, schema-compatibility checks, immutable version history, and validated PostgreSQL-backed records.
- Record create/edit/delete with active-AppSpec validation and explicit delete confirmation.
- PostgreSQL row-level security on user-owned projects, versions, records, documents, actions, usage, and MCP credentials.
- Monthly per-account request quotas, a cap on repeated failed attempts, and a serialized global daily **estimated-cost** budget.
- An allowlisted table/form component registry. No model-generated source code or SQL.
- Retryable text/Markdown ingestion, pgvector retrieval, and assistant answers attributed to saved records and quoted source passages.
- MCP tools/resources with one-time bearer credentials, record proposals, approval inbox, and audit history.
- A deterministic 20-case app-spec evaluation suite.

Public sharing, role/organization management, MCP Apps, voice/image input, PDF ingestion, and billing are not implemented.

## Run locally

Requirements: Node.js 20.9 or newer, npm, Docker (or PostgreSQL 17 with the `vector` extension available).

1. Install packages:

   ```sh
   npm ci
   ```

2. Start PostgreSQL with pgvector and a separate, non-owner app role:

   ```sh
   docker compose up -d db
   ```

3. Copy `.env.example` to `.env.local`. Generate a new Better Auth secret with `openssl rand -base64 32`, set `GEMINI_API_KEY` using a Google AI Studio key, and configure `RESEND_API_KEY` and a verified `EMAIL_FROM` for account email flows. The default generation model is `gemini-3.1-flash-lite`; override it with `GEMINI_MODEL` if needed.

4. Apply the schema using the migration-only database role, then load the read-only guest demo using the restricted application role:

   ```sh
   npm run db:migrate
   npm run db:seed
   ```

   Keep `MIGRATION_DATABASE_URL` restricted to deployment/migration jobs. The app connects with the non-owner `DATABASE_URL` role so PostgreSQL RLS is enforced even if migrations run as the database owner.

5. Start the app:

   ```sh
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000). Create an account to generate apps and save records; the guest demo is read-only.

## Environment

See [.env.example](./.env.example). `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, and `GEMINI_API_KEY` are required for account and AI flows. `MIGRATION_DATABASE_URL` is required by schema migration and document re-embedding jobs. New document vectors use `gemini-embedding-001` with 1,536 dimensions to match pgvector.

The configured Gemini models have a free tier, subject to Google's model and rate limits. Free-tier prompts and responses may be used by Google to improve its products; do not send confidential business data unless that use is acceptable. The app does not enable a paid Google plan or billing. Cost estimates use the published standard token rates as a conservative guard, even while calls fit within free-tier allocations; configure the `AI_*_COST_PER_MILLION` variables if rates change. There is no billing integration.

Google's current Gemini API terms require paid services for API clients made available to users in the EEA, Switzerland, or the UK. The free-tier configuration must not be deployed for users in those regions; confirm Google's terms and your organization's data policies before launch.

After applying the new migration to a database containing documents, run `npm run db:reembed` once before using document search. This resumable job updates legacy vectors in batches using the Gemini free-tier API. It uses `MIGRATION_DATABASE_URL` and sets each account's transaction-local RLS context; keep that credential server-side.

## Engineering

```sh
npm run typecheck
npm run lint
npm test # set DATABASE_URL to include the mocked API workflow integration tests
npm run test:db # after applying migrations to a local database
npm run build
```

`npm run evals` sends 20 live Gemini requests, spaced four seconds apart to reduce free-tier throttling. It requires a database and `GEMINI_API_KEY` and consumes Gemini free-tier request quota. The deterministic, mocked tests make no model calls.

PostgreSQL RLS is applied to user-owned application data. API queries set a transaction-local `app.user_id` from the authenticated Better Auth session; the guest endpoint uses a fixed demo identity and only exposes read operations. The runtime database credential must remain server-only and should be a restricted, managed, pooled Postgres credential in production.

`src/lib/db/migrations` contains the checked-in migrations. To update the typed schema, edit `src/lib/db/schema.ts`, run `npm run db:generate`, review the generated SQL, and add any required RLS policies before applying it.

## Current limits

- The guest app is seeded in Postgres and cannot be modified.
- Arabic localization currently covers the home screen; app and account flows remain in English.
- Account email flows use Resend and require a verified sender/key in each deployment.
- Sharing/public publishing and version rollback are not exposed. Generated project specs start at v1; refinements append immutable versions.
- The assistant retrieves relevant saved records and document passages. It does not treat prompts, records, or documents as authorization and does not mutate records.
- MCP credentials are account-wide and scoped to read app/record data plus proposing records for human review. Revoke credentials you no longer need.
- `npm run evals` performs 20 live Gemini requests. It requires the database and `GEMINI_API_KEY` and consumes free-tier request quota.
- Quotas are enforced server-side per account and globally by a daily estimated-cost reservation. The estimate is only as accurate as the selected model's configured token rates and is not a hard limit on a provider's billed amount.
