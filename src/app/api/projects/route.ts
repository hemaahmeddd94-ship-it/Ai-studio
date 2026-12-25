import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { projects } from "@/lib/db/schema";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to view your projects." },
      { status: 401 },
    );
  }

  const items = await withUserContext(user.id, async (transaction) => {
    const rows = await transaction
      .select({
        id: projects.id,
        name: projects.name,
      })
      .from(projects)
      .orderBy(desc(projects.updatedAt));

    return rows;
  });

  return NextResponse.json({ projects: items });
}
