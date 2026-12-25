# Staging and production deployment

AI Studio is packaged as a Node 24 standalone Next.js application. The app does
not provision infrastructure or run database migrations when it starts.
Staging and production should use separate app deployments, databases, email
sender configuration, Gemini credentials, and auth secrets.

## Managed PostgreSQL

Provision a managed PostgreSQL 17 database with the `pgvector` extension
available. Use two database credentials per environment:

- `MIGRATION_DATABASE_URL` is a deployment-job credential allowed to create and
  alter the application's schema and policies.
- `DATABASE_URL` is the app's restricted runtime credential. It must not own
  the tables, bypass row-level security, or have DDL privileges. Grant it only
  the runtime data operations needed by the migrations and the Better Auth
  tables. Use the provider's TLS and pooled connection settings.

If the managed service requires an administrator to enable extensions, enable
`vector` before running migrations. Do not reuse the local Docker credentials
from `docker-compose.yml`.

## Required environment

Set these in the app's secret/environment manager, not in the image:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Restricted runtime PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Random secret of at least 32 characters; unique per environment |
| `BETTER_AUTH_URL` | Public HTTPS origin of this environment |
| `GEMINI_API_KEY` | Gemini provider key for generation, embeddings, and assistant answers |
| `RESEND_API_KEY` | Resend API key for verification, password reset, and deletion emails |
| `EMAIL_FROM` | Verified sender, for example `AI Studio <noreply@example.com>` |

The separately scoped migration job also needs `MIGRATION_DATABASE_URL`. Cost
and quota variables are optional and default to the limits in `.env.example`:
`AI_GLOBAL_DAILY_BUDGET_USD`, `AI_INPUT_COST_PER_MILLION`,
`AI_OUTPUT_COST_PER_MILLION`, and `AI_EMBEDDING_COST_PER_MILLION`.
These are estimates and do not cap the provider's billed amount.

Keep the `BETTER_AUTH_URL` and trusted callback origin aligned with the
environment's HTTPS origin. Do not enable account creation until the email
sender is verified and delivery has been tested.

## Release and migration sequence

1. Build and publish the application image from the reviewed commit:

   ```sh
   docker build -t ai-studio:<release> .
   ```

2. Before deploying the image, run the checked-in Drizzle migrations as a
   separate one-off job using the migration credential:

   ```sh
   npm ci
   MIGRATION_DATABASE_URL="$MIGRATION_DATABASE_URL" npm run db:migrate
   ```

   `drizzle.config.ts` loads the migration URL; never pass the migration
   credential to the running app.
3. Deploy the image with the runtime variables above and the restricted
   `DATABASE_URL`. Configure the platform's HTTPS ingress, request-size limits,
   and health monitoring.
4. On staging, verify sign-up/email verification, password recovery, account
   deletion, app generation/refinement, record CRUD, document retry/removal,
   assistant citations, and MCP approval before promoting the same image and
   migrations to production.
5. Monitor structured JSON events on stdout. Application errors have an error
   ID and safe category/type/status metadata; no prompt, record, document,
   email, token, or credential is included. Forward logs to the platform's
   access-controlled log/alert service and alert on `database`,
   `gemini_rate_limit`, `ai_budget`, and `application` categories.

The runtime server command in the image is `node server.js`; migrations are
not part of its startup path. Roll forward with a new migration for schema
changes—do not edit already-applied migration files.

## Backup and restore

Use the managed provider's encrypted, point-in-time backup service where
available. Also take periodic logical backups to a private encrypted location
outside the database account. For example:

```sh
pg_dump --format=custom --no-owner --no-acl "$MIGRATION_DATABASE_URL" \
  --file="ai-studio-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Restrict backup access because it contains account credentials, app records,
uploaded text, and embeddings. Test restore procedures in an isolated
environment; never restore a production dump over a live production database.
Create/enable the `vector` extension and required database roles first, then
restore using an administrative/migration credential. Review row-level
security policies and ownership after restore, and test both authorized and
unauthorized access with `npm run test:db`. Retain backups according to your
organization's privacy and retention policy and securely remove expired copies.

## Manual release configuration

- Create separate managed PostgreSQL databases and restricted runtime/migration
  credentials for staging and production.
- Enable pgvector if the managed provider does not enable it by default.
- Configure verified sender domains and separate Resend API keys.
- Create separate Gemini API keys and set project-level provider quotas/budget
  alerts. Do not use the app's estimated budget as a billing cap.
- Generate unique Better Auth secrets, configure HTTPS origins, and store all
  secrets in the host's secret manager.
- Configure platform log retention/alerts and encrypted database backup/PITR.
