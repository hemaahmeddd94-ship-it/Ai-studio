import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { Client } from "pg";
import { demoAppSpec, demoRecords } from "@/lib/app-spec";
import { closeDb, getDb, withUserContext } from "@/lib/db";
import {
  appVersions,
  dailyBudgets,
  documentChunks,
  documents,
  projects,
  records,
  usageEvents,
} from "@/lib/db/schema";

const state = vi.hoisted(() => ({
  userId: "",
  providerGenerate: vi.fn(),
  embedTexts: vi.fn(),
  embedQuestion: vi.fn(),
  generateText: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  getCurrentUser: vi.fn(async () => ({ id: state.userId })),
}));

vi.mock("@/lib/generation/provider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/generation/provider")>()),
  getAppSpecProvider: vi.fn(() => ({
    modelId: "gemini-3.1-flash-lite",
    generate: state.providerGenerate,
  })),
  getGeminiLanguageModel: vi.fn(() => ({ modelId: "gemini-3.1-flash-lite" })),
}));

vi.mock("@/lib/generation/embeddings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/generation/embeddings")>()),
  embedTexts: state.embedTexts,
  embedQuestion: state.embedQuestion,
}));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: state.generateText,
}));

import { GET as getAuditLog } from "@/app/api/audit/route";
import { POST as resolveApproval } from "@/app/api/approvals/[actionId]/route";
import { POST as generateApp } from "@/app/api/generate/route";
import { POST as uploadDocument } from "@/app/api/projects/[projectId]/documents/route";
import { POST as askAssistant } from "@/app/api/projects/[projectId]/assistant/route";
import { GET as getRecords } from "@/app/api/projects/[projectId]/records/route";
import { proposeRecordAction } from "@/lib/agent-actions";
import { GoogleRateLimitError } from "@/lib/generation/google-retry";
import { embeddingDimensions, embeddingModelId } from "@/lib/generation/embeddings";
import { reembedChunkBatch } from "@/lib/generation/reembed";

const databaseEnabled = Boolean(process.env.DATABASE_URL);
const describeWithDatabase = describe.skipIf(!databaseEnabled);
const testVector = Array.from({ length: embeddingDimensions }, (_, index) =>
  index === 0 ? 1 : 0,
);
let projectId = "";

function request(url: string, body: unknown) {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createProject(userId: string, name: string) {
  return withUserContext(userId, async (transaction) => {
    const [project] = await transaction
      .insert(projects)
      .values({ userId, name })
      .returning({ id: projects.id });
    if (!project) {
      throw new Error("Could not create integration-test project.");
    }
    await transaction.insert(appVersions).values({
      projectId: project.id,
      userId,
      version: 1,
      spec: demoAppSpec,
    });
    return project.id;
  });
}

describeWithDatabase("API workflows with mocked Gemini services", () => {
  beforeEach(async () => {
    vi.stubEnv("AI_GLOBAL_DAILY_BUDGET_USD", "100");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.1-flash-lite");
    state.userId = `integration-${randomUUID()}`;
    projectId = await createProject(state.userId, "Workflow integration test");
    state.providerGenerate.mockReset().mockResolvedValue({
      spec: demoAppSpec,
      promptTokens: 50,
      completionTokens: 25,
    });
    state.embedTexts.mockReset().mockImplementation(async (values: string[]) => ({
      embeddings: values.map(() => testVector),
      usage: { tokens: 12 },
    }));
    state.embedQuestion.mockReset().mockResolvedValue({
      embedding: testVector,
      tokens: 3,
    });
    state.generateText.mockReset().mockResolvedValue({
      output: {
        answer: "The contract renews on October 18.",
        sourceNumbers: [1],
      },
      usage: { inputTokens: 25, outputTokens: 9 },
    });
  });

  afterEach(async () => {
    if (projectId && state.userId) {
      await withUserContext(state.userId, async (transaction) => {
        await transaction.delete(projects).where(eq(projects.id, projectId));
        await transaction
          .delete(usageEvents)
          .where(eq(usageEvents.userId, state.userId));
      });
    }
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    if (databaseEnabled) {
      await closeDb();
    }
  });

  it("generates and persists a versioned validated AppSpec", async () => {
    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.project.spec).toEqual(demoAppSpec);
    const saved = await withUserContext(state.userId, async (transaction) =>
      transaction
        .select({ id: appVersions.id })
        .from(appVersions)
        .where(eq(appVersions.projectId, body.project.id)),
    );
    expect(saved).toHaveLength(1);
  });

  it("rejects an invalid AppSpec without persisting a project", async () => {
    state.providerGenerate.mockResolvedValue({
      spec: { ...demoAppSpec, executable: "DROP TABLE records" },
      promptTokens: 20,
      completionTokens: 10,
    });

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    expect(response.status).toBe(502);
    const saved = await withUserContext(state.userId, async (transaction) =>
      transaction
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.userId, state.userId)),
    );
    expect(saved).toHaveLength(1);
  });

  it("returns a provider error without creating a project", async () => {
    state.providerGenerate.mockRejectedValue(new Error("Gemini unavailable"));

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    expect(response.status).toBe(502);
  });

  it("returns a clear 429 and releases an unbilled rate-limit reservation", async () => {
    const day = new Date().toISOString().slice(0, 10);
    const [budgetBefore] = await getDb()
      .select({ reservedCostUsd: dailyBudgets.reservedCostUsd })
      .from(dailyBudgets)
      .where(eq(dailyBudgets.day, day));
    state.providerGenerate.mockRejectedValue(
      new GoogleRateLimitError({ statusCode: 429 }),
    );

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    const [event] = await withUserContext(state.userId, async (transaction) =>
      transaction
        .select({ status: usageEvents.status, cost: usageEvents.estimatedCostUsd })
        .from(usageEvents)
        .where(eq(usageEvents.userId, state.userId)),
    );
    const [budgetAfter] = await getDb()
      .select({ reservedCostUsd: dailyBudgets.reservedCostUsd })
      .from(dailyBudgets)
      .where(eq(dailyBudgets.day, day));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(event).toMatchObject({ status: "failed", cost: "0.000000" });
    expect(Number(budgetAfter?.reservedCostUsd ?? 0)).toBeCloseTo(
      Number(budgetBefore?.reservedCostUsd ?? 0),
      6,
    );
  });

  it("rejects generation when the monthly account quota is exhausted", async () => {
    await withUserContext(state.userId, async (transaction) => {
      await transaction.insert(usageEvents).values(
        Array.from({ length: 30 }, () => ({
          userId: state.userId,
          status: "completed",
          model: "gemini-3.1-flash-lite",
        })),
      );
    });

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("30 app generations");
    expect(state.providerGenerate).not.toHaveBeenCalled();
  });

  it("rejects generation when the global daily budget is exhausted", async () => {
    vi.stubEnv("AI_GLOBAL_DAILY_BUDGET_USD", "0.000001");

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("daily generation budget");
    expect(state.providerGenerate).not.toHaveBeenCalled();
  });

  it("uploads a document and returns an answer with a verified source citation", async () => {
    const upload = await uploadDocument(
      request(`/api/projects/${projectId}/documents`, {
        filename: "renewal.txt",
        text: "Acme Corp's contract renews on October 18. The account owner is Jordan.",
      }),
      { params: Promise.resolve({ projectId }) },
    );
    expect(upload.status).toBe(201);
    const uploaded = (await upload.json()).document;
    expect(uploaded.status).toBe("ready");

    const chunks = await withUserContext(state.userId, async (transaction) => {
      await transaction
        .update(documentChunks)
        .set({ embeddingModel: "legacy" })
        .where(eq(documentChunks.documentId, uploaded.id));
      return transaction
        .select({ id: documentChunks.id, content: documentChunks.content })
        .from(documentChunks)
        .innerJoin(documents, eq(documents.id, documentChunks.documentId))
        .where(eq(documents.id, uploaded.id));
    });
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await reembedChunkBatch(client, state.userId, chunks);
    } finally {
      await client.end();
    }

    const answer = await askAssistant(
      request(`/api/projects/${projectId}/assistant`, {
        question: "When does the Acme contract renew?",
      }),
      { params: Promise.resolve({ projectId }) },
    );
    const result = await answer.json();

    expect(answer.status).toBe(200);
    expect(result.answer).toContain("October 18");
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]).toMatchObject({
      filename: "renewal.txt",
      excerpt: expect.stringContaining("October 18"),
      start: 0,
    });
    expect(embeddingModelId).toBe("gemini-embedding-001");
    const [reembeddedChunk] = await withUserContext(
      state.userId,
      async (transaction) =>
        transaction
          .select({ embeddingModel: documentChunks.embeddingModel })
          .from(documentChunks)
          .where(eq(documentChunks.documentId, uploaded.id)),
    );
    expect(reembeddedChunk?.embeddingModel).toBe(embeddingModelId);
  });

  it("runs the MCP record proposal through approval, rejection, and audit", async () => {
    const approvedProposal = await proposeRecordAction(
      state.userId,
      projectId,
      demoRecords[0]!,
    );
    expect(approvedProposal.kind).toBe("created");
    if (approvedProposal.kind !== "created") {
      throw new Error("Expected the MCP proposal to be created.");
    }

    const approved = await resolveApproval(
      request(`/api/approvals/${approvedProposal.action.id}`, {
        decision: "approve",
      }),
      { params: Promise.resolve({ actionId: approvedProposal.action.id }) },
    );
    expect(approved.status).toBe(200);
    expect((await approved.json()).status).toBe("executed");

    const rejectedProposal = await proposeRecordAction(
      state.userId,
      projectId,
      demoRecords[1]!,
    );
    expect(rejectedProposal.kind).toBe("created");
    if (rejectedProposal.kind !== "created") {
      throw new Error("Expected the second MCP proposal to be created.");
    }
    const rejected = await resolveApproval(
      request(`/api/approvals/${rejectedProposal.action.id}`, {
        decision: "reject",
      }),
      { params: Promise.resolve({ actionId: rejectedProposal.action.id }) },
    );
    expect((await rejected.json()).status).toBe("rejected");

    const auditResponse = await getAuditLog();
    const audit = await auditResponse.json();
    expect(audit.events.map((event: { event: string }) => event.event)).toEqual(
      expect.arrayContaining([
        "action_proposed",
        "action_approved",
        "action_rejected",
      ]),
    );
  });

  it("does not let one account fetch another account's records", async () => {
    const otherUserId = `integration-other-${randomUUID()}`;
    const otherProjectId = await createProject(
      otherUserId,
      "Private other-account project",
    );
    await withUserContext(otherUserId, async (transaction) => {
      await transaction.insert(records).values({
        projectId: otherProjectId,
        userId: otherUserId,
        data: demoRecords[0]!,
      });
    });

    const response = await getRecords(
      new Request(`http://localhost/api/projects/${otherProjectId}/records`),
      { params: Promise.resolve({ projectId: otherProjectId }) },
    );
    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("Project not found.");

    await withUserContext(otherUserId, async (transaction) => {
      await transaction.delete(projects).where(eq(projects.id, otherProjectId));
      await transaction
        .delete(usageEvents)
        .where(eq(usageEvents.userId, otherUserId));
    });
  });

  it("caps failed requests per account without counting them as successful quota use", async () => {
    await withUserContext(state.userId, async (transaction) => {
      await transaction.insert(usageEvents).values(
        Array.from({ length: 5 }, () => ({
          userId: state.userId,
          status: "failed",
          model: "gemini-3.1-flash-lite",
          estimatedCostUsd: "0",
        })),
      );
    });

    const response = await generateApp(
      request("/api/generate", { prompt: "Create a customer renewal tracker" }),
    );
    expect(response.status).toBe(429);
    expect((await response.json()).error).toContain("unsuccessful or in-progress");
    expect(state.providerGenerate).not.toHaveBeenCalled();
  });
});
