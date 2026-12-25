import type { AppRecord, AppSpec } from "@/lib/app-spec";
import { sql } from "drizzle-orm";
import {
  boolean,
  bigint,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const users = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verifications = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimits = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("projects_user_id_idx").on(table.userId),
    pgPolicy("projects_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const appVersions = pgTable(
  "app_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    version: integer("version").notNull(),
    spec: jsonb("spec").$type<AppSpec>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("app_versions_project_version_idx").on(
      table.projectId,
      table.version,
    ),
    index("app_versions_user_id_idx").on(table.userId),
    pgPolicy("app_versions_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const records = pgTable(
  "records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    data: jsonb("data").$type<AppRecord>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("records_project_created_idx").on(table.projectId, table.createdAt),
    index("records_user_id_idx").on(table.userId),
    pgPolicy("records_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    requestId: uuid("request_id").notNull().defaultRandom(),
    status: text("status").notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    estimatedCostUsd: text("estimated_cost_usd").notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("usage_events_user_created_idx").on(table.userId, table.createdAt),
    uniqueIndex("usage_events_request_id_idx").on(table.requestId),
    pgPolicy("usage_events_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const dailyBudgets = pgTable("daily_budgets", {
  day: date("day").primaryKey(),
  reservedCostUsd: numeric("reserved_cost_usd", {
    precision: 12,
    scale: 6,
  })
    .notNull()
    .default("0"),
});

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    filename: text("filename").notNull(),
    sourceText: text("source_text"),
    chunkCount: integer("chunk_count").notNull(),
    status: text("status").notNull().default("processing"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("documents_project_id_idx").on(table.projectId),
    index("documents_user_id_idx").on(table.userId),
    pgPolicy("documents_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    sourceStart: integer("source_start").notNull(),
    sourceEnd: integer("source_end").notNull(),
    embeddingModel: text("embedding_model").notNull().default("legacy"),
    embedding: vector("embedding", { dimensions: 1536 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("document_chunks_project_id_idx").on(table.projectId),
    index("document_chunks_document_index_idx").on(
      table.documentId,
      table.chunkIndex,
    ),
    index("document_chunks_user_id_idx").on(table.userId),
    pgPolicy("document_chunks_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const agentActions = pgTable(
  "agent_actions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<AppRecord>().notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("agent_actions_user_status_idx").on(table.userId, table.status),
    pgPolicy("agent_actions_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    actionId: uuid("action_id").references(() => agentActions.id, {
      onDelete: "set null",
    }),
    event: text("event").notNull(),
    details: jsonb("details").$type<Record<string, string | number>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_events_project_created_idx").on(
      table.projectId,
      table.createdAt,
    ),
    index("audit_events_user_id_idx").on(table.userId),
    pgPolicy("audit_events_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();

export const mcpTokens = pgTable(
  "mcp_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("mcp_tokens_user_id_idx").on(table.userId),
    pgPolicy("mcp_tokens_user_isolation", {
      for: "all",
      using: sql`${table.userId} = current_setting('app.user_id', true)`,
      withCheck: sql`${table.userId} = current_setting('app.user_id', true)`,
    }),
  ],
).enableRLS();
