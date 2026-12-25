import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { AppSpecSchema, createRecordSchema } from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import { appVersions, projects, records } from "@/lib/db/schema";
import { readJsonBody } from "@/lib/read-json";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to access this project." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const result = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return null;
    }

    const savedVersions = await transaction
      .select({
        version: appVersions.version,
        spec: appVersions.spec,
        createdAt: appVersions.createdAt,
      })
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(50);
    const version = savedVersions[0];
    const spec = AppSpecSchema.safeParse(version?.spec);
    if (!spec.success) {
      throw new Error("Saved app specification is invalid.");
    }
    const versionHistory = savedVersions.map((saved) => {
      const savedSpec = AppSpecSchema.safeParse(saved.spec);
      if (!savedSpec.success) {
        throw new Error("A saved app version is invalid.");
      }
      return {
        version: saved.version,
        title: savedSpec.data.title,
        createdAt: saved.createdAt,
      };
    });

    const savedRecords = await transaction
      .select({
        id: records.id,
        data: records.data,
        createdAt: records.createdAt,
      })
      .from(records)
      .where(eq(records.projectId, projectId))
      .orderBy(desc(records.createdAt));

    return {
      ...project,
      version: version.version,
      spec: spec.data,
      records: savedRecords,
      versionHistory,
    };
  });

  if (!result) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  return NextResponse.json({ project: result });
}

export async function POST(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save records." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.message },
      { status: body.status },
    );
  }

  const result = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return { kind: "missing" as const };
    }

    const [version] = await transaction
      .select()
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(1);
    const spec = AppSpecSchema.safeParse(version?.spec);
    if (!spec.success) {
      throw new Error("Saved app specification is invalid.");
    }

    const parsedRecord = createRecordSchema(spec.data).safeParse(body.value);
    if (!parsedRecord.success) {
      return { kind: "invalid" as const };
    }

    const [createdRecord] = await transaction
      .insert(records)
      .values({
        projectId,
        userId: user.id,
        data: parsedRecord.data,
      })
      .returning({
        id: records.id,
        data: records.data,
        createdAt: records.createdAt,
      });

    if (!createdRecord) {
      throw new Error("Failed to save the record.");
    }

    return { kind: "created" as const, record: createdRecord };
  });

  if (result.kind === "missing") {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  if (result.kind === "invalid") {
    return NextResponse.json(
      { error: "Record values do not match this app's fields." },
      { status: 400 },
    );
  }
  return NextResponse.json({ record: result.record }, { status: 201 });
}
