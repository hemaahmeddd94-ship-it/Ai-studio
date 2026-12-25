import { eq } from "drizzle-orm";
import { demoAppSpec, demoRecords } from "../src/lib/app-spec";
import { closeDb, withUserContext } from "../src/lib/db";
import { appVersions, projects, records } from "../src/lib/db/schema";

const demoProjectId = "60b2407e-7817-475e-82cb-77b6a928414c";
const demoUserId = "guest-demo";

async function seed() {
  try {
    await withUserContext(demoUserId, async (transaction) => {
      await transaction
        .insert(projects)
        .values({
          id: demoProjectId,
          userId: demoUserId,
          name: demoAppSpec.title,
        })
        .onConflictDoNothing();

      await transaction
        .insert(appVersions)
        .values({
          projectId: demoProjectId,
          userId: demoUserId,
          version: 1,
          spec: demoAppSpec,
        })
        .onConflictDoNothing();

      const existingRecords = await transaction
        .select({ id: records.id })
        .from(records)
        .where(eq(records.projectId, demoProjectId))
        .limit(1);

      if (existingRecords.length === 0) {
        await transaction.insert(records).values(
          demoRecords.map((data) => ({
            projectId: demoProjectId,
            userId: demoUserId,
            data,
          })),
        );
      }
    });

    console.info("Seeded the read-only guest demo project.");
  } finally {
    await closeDb();
  }
}

seed().catch((error: unknown) => {
  console.error("Could not seed the read-only guest demo project.", error);
  process.exitCode = 1;
});
