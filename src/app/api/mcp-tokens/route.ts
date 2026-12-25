import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { mcpTokens } from "@/lib/db/schema";
import { createMcpToken } from "@/lib/security";
import { readJsonBody } from "@/lib/read-json";

const createTokenSchema = z
  .object({ name: z.string().trim().min(2).max(48) })
  .strict();

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to manage MCP tokens." }, { status: 401 });
  }

  const tokens = await withUserContext(user.id, async (transaction) =>
    transaction
      .select({
        id: mcpTokens.id,
        name: mcpTokens.name,
        createdAt: mcpTokens.createdAt,
        lastUsedAt: mcpTokens.lastUsedAt,
      })
      .from(mcpTokens)
      .where(eq(mcpTokens.userId, user.id))
      .orderBy(desc(mcpTokens.createdAt)),
  );
  return NextResponse.json({ tokens });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to create an MCP token." }, { status: 401 });
  }
  const body = await readJsonBody(request, 2_048);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const parsed = createTokenSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Token names must contain 2–48 characters." },
      { status: 400 },
    );
  }

  const token = createMcpToken(user.id);
  const result = await withUserContext(user.id, async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`mcp-tokens:${user.id}`}))`,
    );
    const existing = await transaction
      .select({ id: mcpTokens.id })
      .from(mcpTokens)
      .where(
        and(eq(mcpTokens.userId, user.id), isNull(mcpTokens.revokedAt)),
      )
      .limit(5);
    if (existing.length >= 5) {
      return null;
    }

    const [created] = await transaction
      .insert(mcpTokens)
      .values({
        userId: user.id,
        name: parsed.data.name,
        tokenHash: token.tokenHash,
      })
      .returning({
        id: mcpTokens.id,
        name: mcpTokens.name,
        createdAt: mcpTokens.createdAt,
      });
    return created;
  });

  if (!result) {
    return NextResponse.json(
      { error: "You can have up to five MCP tokens." },
      { status: 429 },
    );
  }
  return NextResponse.json({ ...result, token: token.token }, { status: 201 });
}
