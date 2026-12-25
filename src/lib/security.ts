import { createHash, randomBytes } from "node:crypto";

export function createMcpToken(userId: string) {
  const userReference = Buffer.from(userId, "utf8").toString("base64url");
  const secret = randomBytes(32).toString("base64url");
  const token = `ais1.${userReference}.${secret}`;
  return { token, tokenHash: hashMcpToken(token) };
}

export function hashMcpToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function readMcpTokenUserId(token: string) {
  if (token.length > 512) {
    return null;
  }
  const match = /^ais1\.([A-Za-z0-9_-]{1,180})\.([A-Za-z0-9_-]{43})$/.exec(
    token,
  );
  if (!match?.[1]) {
    return null;
  }
  try {
    const userId = Buffer.from(match[1], "base64url").toString("utf8");
    return /^[\w-]{1,128}$/.test(userId) &&
      Buffer.from(userId, "utf8").toString("base64url") === match[1]
      ? userId
      : null;
  } catch {
    return null;
  }
}
