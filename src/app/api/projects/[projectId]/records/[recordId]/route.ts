import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { AppSpecSchema, createRecordSchema } from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import { appVersions, projects, records } from "@/lib/db/schema";
import { readJsonBody } from "@/lib/read-json";

type RouteContext = {
  params: Promise<{ projectId: string; recordId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to edit records." }, { status: 401 });
  }

  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const { projectId, recordId } = await context.params;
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
      .select({ spec: appVersions.spec })
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(1);
    const spec = AppSpecSchema.safeParse(version?.spec);
    if (!spec.success) {
      throw new Error("The active app specification is invalid.");
    }
    const parsedRecord = createRecordSchema(spec.data).safeParse(body.value);
    if (!parsedRecord.success) {
      return { kind: "invalid" as const };
    }

    const [record] = await transaction
      .update(records)
      .set({ data: parsedRecord.data, updatedAt: new Date() })
      .where(
        and(
          eq(records.id, recordId),
          eq(records.projectId, projectId),
          eq(records.userId, user.id),
        ),
      )
      .returning({
        id: records.id,
        data: records.data,
        createdAt: records.createdAt,
        updatedAt: records.updatedAt,
      });
    return record
      ? { kind: "updated" as const, record }
      : { kind: "record_missing" as const };
  });

  if (result.kind === "missing" || result.kind === "record_missing") {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }
  if (result.kind === "invalid") {
    return NextResponse.json(
      { error: "Record values do not match this app's active fields." },
      { status: 400 },
    );
  }
  return NextResponse.json({ record: result.record });
}

export async function DELETE(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to delete records." }, { status: 401 });
  }
  const body = await readJsonBody(request, 1_024);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  if (
    typeof body.value !== "object" ||
    body.value === null ||
    !("confirm" in body.value) ||
    body.value.confirm !== true
  ) {
    return NextResponse.json(
      { error: "Confirm that you want to permanently delete this record." },
      { status: 400 },
    );
  }

  const { projectId, recordId } = await context.params;
  const deleted = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return false;
    }
    const rows = await transaction
      .delete(records)
      .where(
        and(
          eq(records.id, recordId),
          eq(records.projectId, projectId),
          eq(records.userId, user.id),
        ),
      )
      .returning({ id: records.id });
    return rows.length > 0;
  });
  if (!deleted) {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }
  return new Response(null, { status: 204 });
}
