import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDb, getDb, withUserContext } from "../src/lib/db";
import { demoAppSpec, demoRecords } from "../src/lib/app-spec";
import {
  agentActions,
  appVersions,
  auditEvents,
  documentChunks,
  documents,
  mcpTokens,
  projects,
  records,
  usageEvents,
} from "../src/lib/db/schema";
import { embeddingDimensions } from "../src/lib/generation/embeddings";

const ownerId = `rls-owner-${randomUUID()}`;
const otherId = `rls-other-${randomUUID()}`;
const projectId = randomUUID();
const versionId = randomUUID();
const recordId = randomUUID();
const documentId = randomUUID();
const actionId = randomUUID();
const auditId = randomUUID();
const tokenId = randomUUID();
const chunkId = randomUUID();
const testVector = Array.from({ length: embeddingDimensions }, (_, index) =>
  index === 0 ? 1 : 0,
);

function hasPostgresCode(error: unknown, code: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && error.code === code) {
    return true;
  }
  return "cause" in error && hasPostgresCode(error.cause, code);
}

async function testRls() {
  try {
    await withUserContext(ownerId, async (transaction) => {
      await transaction.insert(projects).values({
        id: projectId,
        userId: ownerId,
        name: "RLS integration test",
      });
      await transaction.insert(appVersions).values({
        id: versionId,
        projectId,
        userId: ownerId,
        version: 1,
        spec: demoAppSpec,
      });
      await transaction.insert(records).values({
        id: recordId,
        projectId,
        userId: ownerId,
        data: demoRecords[0]!,
      });
      await transaction.insert(documents).values({
        id: documentId,
        projectId,
        userId: ownerId,
        filename: "rls-test.txt",
        sourceText: "private RLS test document",
        chunkCount: 1,
        status: "ready",
      });
      await transaction.insert(documentChunks).values({
        id: chunkId,
        documentId,
        projectId,
        userId: ownerId,
        chunkIndex: 0,
        content: "private RLS test chunk",
        sourceStart: 0,
        sourceEnd: 23,
        embeddingModel: "gemini-embedding-001",
        embedding: testVector,
      });
      await transaction.insert(agentActions).values({
        id: actionId,
        projectId,
        userId: ownerId,
        kind: "create_record",
        payload: demoRecords[0]!,
      });
      await transaction.insert(auditEvents).values({
        id: auditId,
        projectId,
        userId: ownerId,
        event: "rls_test",
        details: { test: 1 },
      });
      await transaction.insert(usageEvents).values({
        userId: ownerId,
        status: "completed",
        model: "rls-test",
      });
      await transaction.insert(mcpTokens).values({
        id: tokenId,
        userId: ownerId,
        name: "RLS test token",
        tokenHash: randomUUID(),
      });
    });

    const ownerCounts = await withUserContext(ownerId, async (transaction) =>
      Promise.all([
        transaction.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)),
        transaction.select({ id: appVersions.id }).from(appVersions).where(eq(appVersions.id, versionId)),
        transaction.select({ id: records.id }).from(records).where(eq(records.id, recordId)),
        transaction.select({ id: documents.id }).from(documents).where(eq(documents.id, documentId)),
        transaction.select({ id: documentChunks.id }).from(documentChunks).where(eq(documentChunks.id, chunkId)),
        transaction.select({ id: agentActions.id }).from(agentActions).where(eq(agentActions.id, actionId)),
        transaction.select({ id: auditEvents.id }).from(auditEvents).where(eq(auditEvents.id, auditId)),
        transaction.select({ id: usageEvents.id }).from(usageEvents).where(eq(usageEvents.userId, ownerId)),
        transaction.select({ id: mcpTokens.id }).from(mcpTokens).where(eq(mcpTokens.id, tokenId)),
      ]),
    );
    const otherCounts = await withUserContext(otherId, async (transaction) =>
      Promise.all([
        transaction.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)),
        transaction.select({ id: appVersions.id }).from(appVersions).where(eq(appVersions.id, versionId)),
        transaction.select({ id: records.id }).from(records).where(eq(records.id, recordId)),
        transaction.select({ id: documents.id }).from(documents).where(eq(documents.id, documentId)),
        transaction.select({ id: documentChunks.id }).from(documentChunks).where(eq(documentChunks.id, chunkId)),
        transaction.select({ id: agentActions.id }).from(agentActions).where(eq(agentActions.id, actionId)),
        transaction.select({ id: auditEvents.id }).from(auditEvents).where(eq(auditEvents.id, auditId)),
        transaction.select({ id: usageEvents.id }).from(usageEvents).where(eq(usageEvents.userId, ownerId)),
        transaction.select({ id: mcpTokens.id }).from(mcpTokens).where(eq(mcpTokens.id, tokenId)),
      ]),
    );
    const unscopedCounts = await Promise.all([
      getDb().select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)),
      getDb().select({ id: appVersions.id }).from(appVersions).where(eq(appVersions.id, versionId)),
      getDb().select({ id: records.id }).from(records).where(eq(records.id, recordId)),
      getDb().select({ id: documents.id }).from(documents).where(eq(documents.id, documentId)),
      getDb().select({ id: documentChunks.id }).from(documentChunks).where(eq(documentChunks.id, chunkId)),
      getDb().select({ id: agentActions.id }).from(agentActions).where(eq(agentActions.id, actionId)),
      getDb().select({ id: auditEvents.id }).from(auditEvents).where(eq(auditEvents.id, auditId)),
      getDb().select({ id: usageEvents.id }).from(usageEvents).where(eq(usageEvents.userId, ownerId)),
      getDb().select({ id: mcpTokens.id }).from(mcpTokens).where(eq(mcpTokens.id, tokenId)),
    ]);

    assert.deepEqual(ownerCounts.map((rows) => rows.length), [1, 1, 1, 1, 1, 1, 1, 1, 1]);
    assert.deepEqual(otherCounts.map((rows) => rows.length), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(unscopedCounts.map((rows) => rows.length), [0, 0, 0, 0, 0, 0, 0, 0, 0]);

    await assert.rejects(
      withUserContext(ownerId, async (transaction) =>
        transaction.insert(projects).values({
          id: randomUUID(),
          userId: otherId,
          name: "Cross-user insert",
        }),
      ),
      (error: unknown) => hasPostgresCode(error, "42501"),
      "a user must not create rows for another user",
    );

    console.info("RLS isolation checks passed for all nine user-owned tables.");
  } finally {
    try {
      await withUserContext(ownerId, async (transaction) => {
        await transaction.delete(projects).where(eq(projects.id, projectId));
        await transaction.delete(usageEvents).where(eq(usageEvents.userId, ownerId));
        await transaction.delete(mcpTokens).where(eq(mcpTokens.id, tokenId));
      });
    } finally {
      await closeDb();
    }
  }
}

testRls().catch((error: unknown) => {
  console.error("RLS integration checks failed.", error);
  process.exitCode = 1;
});
