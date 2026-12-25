import { desc, eq } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { AppSpecSchema } from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import { appVersions, projects, records } from "@/lib/db/schema";

const demoProjectId = "60b2407e-7817-475e-82cb-77b6a928414c";

export async function GET() {
  await connection();
  try {
    const project = await withUserContext("guest-demo", async (transaction) => {
      const [savedProject] = await transaction
        .select()
        .from(projects)
        .where(eq(projects.id, demoProjectId))
        .limit(1);

      if (!savedProject) {
        return null;
      }

      const [version] = await transaction
        .select()
        .from(appVersions)
        .where(eq(appVersions.projectId, demoProjectId))
        .orderBy(desc(appVersions.version))
        .limit(1);

      const savedRecords = await transaction
        .select({
          id: records.id,
          data: records.data,
          createdAt: records.createdAt,
        })
        .from(records)
        .where(eq(records.projectId, demoProjectId))
        .orderBy(desc(records.createdAt));

      return {
        id: savedProject.id,
        name: savedProject.name,
        spec: version?.spec,
        records: savedRecords,
      };
    });

    if (!project) {
      return NextResponse.json(
        { error: "The guest demo has not been seeded. Run npm run db:seed." },
        { status: 503 },
      );
    }

    const parsedSpec = AppSpecSchema.safeParse(project.spec);
    if (!parsedSpec.success) {
      return NextResponse.json(
        { error: "The saved guest demo specification is invalid." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ...project, spec: parsedSpec.data });
  } catch (error) {
    console.error("Failed to load guest demo.", error);
    return NextResponse.json(
      { error: "The guest demo is temporarily unavailable." },
      { status: 503 },
    );
  }
}
