import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { getDb, withUserContext } from "@/lib/db";
import {
  accounts,
  mcpTokens,
  projects,
  rateLimits,
  sessions,
  usageEvents,
  users,
  verifications,
} from "@/lib/db/schema";
import { sendTransactionalEmail } from "@/lib/email";

export function getAuth() {
  if (!process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) {
    throw new Error(
      "BETTER_AUTH_SECRET and BETTER_AUTH_URL are required for account access.",
    );
  }

  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      camelCase: true,
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        sendTransactionalEmail({
          to: user.email,
          subject: "Reset your AI Studio password",
          text: `Reset your password using this one-time link:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) =>
        sendTransactionalEmail({
          to: user.email,
          subject: "Verify your AI Studio email",
          text: `Verify your email address using this link:\n\n${url}\n\nIf you did not create this account, you can ignore this email.`,
          developmentLink: url,
        }),
    },
    user: {
      deleteUser: {
        enabled: true,
        sendDeleteAccountVerification: async ({ user, url }) =>
          sendTransactionalEmail({
            to: user.email,
            subject: "Confirm your AI Studio account deletion",
            text: `Permanently delete your account and private app data using this one-time link:\n\n${url}\n\nIf you did not request deletion, you can ignore this email.`,
          }),
        beforeDelete: async (user) => {
          await withUserContext(user.id, async (transaction) => {
            await transaction
              .delete(projects)
              .where(eq(projects.userId, user.id));
            await transaction
              .delete(usageEvents)
              .where(eq(usageEvents.userId, user.id));
            await transaction
              .delete(mcpTokens)
              .where(eq(mcpTokens.userId, user.id));
            await transaction
              .delete(verifications)
              .where(eq(verifications.value, user.id));
          });
        },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 120,
      customRules: {
        "/sign-up/email": { window: 60, max: 5 },
        "/sign-in/email": { window: 60, max: 10 },
        "/send-verification-email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 5 },
      },
    },
    trustedOrigins: [
      ...process.env.BETTER_AUTH_URL.split(",").map((origin) => origin.trim()),
      ...(process.env.NODE_ENV === "development"
        ? ["https://localhost:3000"]
        : []),
    ],
  });
}
