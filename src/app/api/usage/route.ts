import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { usageEvents } from "@/lib/db/schema";

const monthlyLimit = 30;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to view usage." }, { status: 401 });
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const result = await withUserContext(user.id, async (transaction) => {
    const [totals] = await transaction
      .select({
        requests: sql<number>`count(*) filter (where ${usageEvents.status} != 'failed')::int`,
        estimatedCostUsd: sql<string>`coalesce(sum(${usageEvents.estimatedCostUsd}::numeric) filter (where ${usageEvents.status} != 'failed'), 0)::text`,
      })
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.userId, user.id),
          gte(usageEvents.createdAt, monthStart),
        ),
      );

    const recent = await transaction
      .select({
        id: usageEvents.id,
        status: usageEvents.status,
        model: usageEvents.model,
        estimatedCostUsd: usageEvents.estimatedCostUsd,
        createdAt: usageEvents.createdAt,
      })
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.userId, user.id),
          gte(usageEvents.createdAt, monthStart),
          ne(usageEvents.status, "reserved"),
        ),
      )
      .orderBy(desc(usageEvents.createdAt))
      .limit(10);
    return { totals, recent };
  });

  return NextResponse.json({
    limit: monthlyLimit,
    requests: result.totals?.requests ?? 0,
    estimatedCostUsd: result.totals?.estimatedCostUsd ?? "0",
    recent: result.recent,
  });
}
