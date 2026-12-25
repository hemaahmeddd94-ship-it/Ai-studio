import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { demoAppSpec, demoRecords } from "@/lib/app-spec";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { closeDb, getDb, withUserContext } from "@/lib/db";
import {
  appVersions,
  documents,
  mcpTokens,
  projects,
  records,
  usageEvents,
  users,
} from "@/lib/db/schema";

const databaseEnabled = Boolean(process.env.DATABASE_URL);
const describeWithDatabase = describe.skipIf(!databaseEnabled);
const emailMessages: Array<{ to: string[]; subject: string; text: string }> = [];

function authRequest(
  path: string,
  body?: unknown,
  cookie?: string,
) {
  return new NextRequest(`http://localhost:3000/api/auth/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin: "http://localhost:3000",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function extractEmailUrl(index: number) {
  const url = emailMessages[index]?.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) {
    throw new Error(`Expected mocked email ${index + 1} to include a link.`);
  }
  return url;
}

function cookieHeader(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

describeWithDatabase("account email and deletion flows", () => {
  afterAll(async () => {
    if (databaseEnabled) {
      await closeDb();
    }
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("verifies email, resets a password, and confirms deletion of account data", async () => {
    const email = `account-${randomUUID()}@example.test`;
    const originalPassword = "Original-password-123";
    const replacementPassword = "Replacement-password-456";
    let userId = "";

    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("EMAIL_FROM", "AI Studio <test@example.test>");
    emailMessages.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).startsWith("https://api.resend.com/emails")) {
          throw new Error("Unexpected external request in account-flow test.");
        }
        emailMessages.push(
          JSON.parse(String(init?.body)) as (typeof emailMessages)[number],
        );
        return new Response(JSON.stringify({ id: "mock-email" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    try {
      const signup = await authPost(
        authRequest("sign-up/email", {
          name: "Test Account",
          email,
          password: originalPassword,
        }),
      );
      expect(signup.status).toBe(200);
      userId = ((await signup.json()) as { user: { id: string } }).user.id;
      expect(emailMessages[0]?.subject).toContain("Verify");
      const unverifiedSignIn = await authPost(
        authRequest("sign-in/email", { email, password: originalPassword }),
      );
      expect(unverifiedSignIn.status).not.toBe(200);

      const verification = await authGet(
        new NextRequest(extractEmailUrl(0), {
          headers: { origin: "http://localhost:3000" },
        }),
      );
      expect([200, 302, 303]).toContain(verification.status);
      const [verifiedUser] = await getDb()
        .select({ emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.id, userId));
      expect(verifiedUser?.emailVerified).toBe(true);

      const resetRequest = await authPost(
        authRequest("request-password-reset", {
          email,
          redirectTo: "http://localhost:3000/forgot-password",
        }),
      );
      expect(resetRequest.status).toBe(200);
      expect(emailMessages[1]?.subject).toContain("Reset");

      const resetLink = await authGet(new NextRequest(extractEmailUrl(1)));
      expect([302, 303]).toContain(resetLink.status);
      const resetLocation = new URL(
        resetLink.headers.get("location")!,
        "http://localhost:3000",
      );
      const resetToken = resetLocation.searchParams.get("token");
      expect(resetToken).toBeTruthy();
      const reset = await authPost(
        authRequest("reset-password", {
          newPassword: replacementPassword,
          token: resetToken,
        }),
      );
      expect(reset.status).toBe(200);

      const signIn = await authPost(
        authRequest("sign-in/email", {
          email,
          password: replacementPassword,
        }),
      );
      expect(signIn.status).toBe(200);
      const cookie = cookieHeader(signIn);
      expect(cookie).toContain("session_token");

      await withUserContext(userId, async (transaction) => {
        const [project] = await transaction
          .insert(projects)
          .values({ userId, name: "Deletion test project" })
          .returning({ id: projects.id });
        if (!project) {
          throw new Error("Could not seed the account-deletion project.");
        }
        await transaction.insert(appVersions).values({
          projectId: project.id,
          userId,
          version: 1,
          spec: demoAppSpec,
        });
        await transaction.insert(records).values({
          projectId: project.id,
          userId,
          data: demoRecords[0]!,
        });
        await transaction.insert(documents).values({
          projectId: project.id,
          userId,
          filename: "deletion-test.txt",
          sourceText: "Private account deletion test text.",
          chunkCount: 0,
          status: "failed",
        });
        await transaction.insert(usageEvents).values({
          userId,
          status: "completed",
          model: "account-flow-test",
        });
        await transaction.insert(mcpTokens).values({
          userId,
          name: "Deletion test token",
          tokenHash: randomUUID(),
        });
      });

      const deletionRequest = await authPost(
        authRequest(
          "delete-user",
          { callbackURL: "http://localhost:3000/" },
          cookie,
        ),
      );
      expect(deletionRequest.status).toBe(200);
      expect(emailMessages[2]?.subject).toContain("deletion");

      const deletion = await authGet(
        new NextRequest(extractEmailUrl(2), {
          headers: {
            origin: "http://localhost:3000",
            cookie,
          },
        }),
      );
      expect([200, 302, 303]).toContain(deletion.status);

      const remaining = await withUserContext(userId, async (transaction) =>
        Promise.all([
          transaction.select({ id: projects.id }).from(projects),
          transaction.select({ id: appVersions.id }).from(appVersions),
          transaction.select({ id: records.id }).from(records),
          transaction.select({ id: documents.id }).from(documents),
          transaction.select({ id: usageEvents.id }).from(usageEvents),
          transaction.select({ id: mcpTokens.id }).from(mcpTokens),
        ]),
      );
      expect(remaining.map((rows) => rows.length)).toEqual([0, 0, 0, 0, 0, 0]);
      expect(
        await getDb().select({ id: users.id }).from(users).where(eq(users.id, userId)),
      ).toHaveLength(0);
    } finally {
      if (userId) {
        await withUserContext(userId, async (transaction) => {
          await transaction.delete(projects).where(eq(projects.userId, userId));
          await transaction.delete(usageEvents).where(eq(usageEvents.userId, userId));
          await transaction.delete(mcpTokens).where(eq(mcpTokens.userId, userId));
        });
        await getDb().delete(users).where(eq(users.id, userId));
      }
    }
  });
});
