import { describe, expect, it } from "vitest";
import {
  createMcpToken,
  hashMcpToken,
  readMcpTokenUserId,
} from "@/lib/security";

describe("MCP credentials", () => {
  it("encodes an opaque user reference and only exposes a verifiable hash", () => {
    const first = createMcpToken("user_01");
    const second = createMcpToken("user_01");

    expect(first.token).not.toBe(second.token);
    expect(readMcpTokenUserId(first.token)).toBe("user_01");
    expect(hashMcpToken(first.token)).toBe(first.tokenHash);
    expect(first.tokenHash).not.toContain(first.token);
    expect(readMcpTokenUserId(`${first.token}extra`)).toBeNull();

    const [prefix, userReference, secret] = first.token.split(".");
    const nonCanonicalReference =
      `${userReference?.slice(0, -1)}${userReference?.endsWith("Q") ? "R" : "Q"}`;
    expect(
      readMcpTokenUserId(`${prefix}.${nonCanonicalReference}.${secret}`),
    ).toBeNull();
  });
});
