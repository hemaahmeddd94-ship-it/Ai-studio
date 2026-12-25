import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { mcpTokens } from "@/lib/db/schema";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ tokenId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to revoke MCP tokens." }, { status: 401 });
  }
  const { tokenId } = await context.params;
  const rows = await withUserContext(user.id, async (transaction) =>
    transaction
      .update(mcpTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(mcpTokens.id, tokenId),
          eq(mcpTokens.userId, user.id),
          isNull(mcpTokens.revokedAt),
        ),
      )
      .returning({ id: mcpTokens.id }),
  );

  if (rows.length === 0) {
    return NextResponse.json({ error: "MCP token not found." }, { status: 404 });
  }
  return new Response(null, { status: 204 });
}
