import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDb, getDb, withUserContext } from "../src/lib/db";
import { projects } from "../src/lib/db/schema";

const ownerId = `rls-owner-${randomUUID()}`;
const otherId = `rls-other-${randomUUID()}`;
const projectId = randomUUID();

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
    });

    const ownerRows = await withUserContext(ownerId, async (transaction) =>
      transaction
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, projectId)),
    );
    const otherRows = await withUserContext(otherId, async (transaction) =>
      transaction
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, projectId)),
    );
    const unscopedRows = await getDb()
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId));

    assert.equal(ownerRows.length, 1, "project owner should see their row");
    assert.equal(otherRows.length, 0, "another user must not see the row");
    assert.equal(
      unscopedRows.length,
      0,
      "requests without a user context must fail closed",
    );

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

    console.info("RLS integration checks passed.");
  } finally {
    try {
      await withUserContext(ownerId, async (transaction) => {
        await transaction.delete(projects).where(eq(projects.id, projectId));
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
