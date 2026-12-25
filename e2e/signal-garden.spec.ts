import { test, expect } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Client as PgClient } from "pg";
import { existsSync, readFileSync, unlinkSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const verificationFile = process.env.E2E_VERIFICATION_FILE;
const outputDirectory = join(process.cwd(), "docs", "media");

async function deleteThrowawayAccount(email: string) {
  if (!process.env.DATABASE_URL) {
    return;
  }
  const database = new PgClient({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  try {
    const result = await database.query<{ id: string }>(
      'select id from "user" where email = $1',
      [email],
    );
    const userId = result.rows[0]?.id;
    if (!userId) {
      return;
    }
    await database.query("begin");
    await database.query("select set_config('app.user_id', $1, true)", [userId]);
    await database.query("delete from projects where user_id = $1", [userId]);
    await database.query("delete from usage_events where user_id = $1", [userId]);
    await database.query("delete from mcp_tokens where user_id = $1", [userId]);
    await database.query('delete from "user" where id = $1', [userId]);
    await database.query("commit");
  } catch (error) {
    await database.query("rollback");
    throw error;
  } finally {
    await database.end();
  }
}

async function deletePreviousWalkthroughAccounts() {
  if (!process.env.DATABASE_URL) {
    return;
  }
  const database = new PgClient({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  try {
    const result = await database.query<{ id: string }>(
      `select id from "user" where email ~ '^signal-garden-[0-9]+@example[.]test$'`,
    );
    for (const { id } of result.rows) {
      await database.query("begin");
      await database.query("select set_config('app.user_id', $1, true)", [id]);
      await database.query("delete from projects where user_id = $1", [id]);
      await database.query("delete from usage_events where user_id = $1", [id]);
      await database.query("delete from mcp_tokens where user_id = $1", [id]);
      await database.query('delete from "user" where id = $1', [id]);
      await database.query("commit");
    }
  } catch (error) {
    await database.query("rollback");
    throw error;
  } finally {
    await database.end();
  }
}

test("Signal Garden account and app workflows", async ({ page, context, baseURL }) => {
  if (!verificationFile || !baseURL) {
    throw new Error("The private E2E configuration is incomplete.");
  }
  mkdirSync(outputDirectory, { recursive: true });
  const email = `signal-garden-${Date.now()}@example.test`;
  const password = "SignalGarden-E2E-2026!";
  let userId: string | undefined;

  try {
    await deletePreviousWalkthroughAccounts();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Good work deserves better tools." })).toBeVisible();
    await page.screenshot({
      path: join(outputDirectory, "signal-garden-home.png"),
      fullPage: true,
    });

    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Switch to Arabic" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await page.screenshot({
      path: join(outputDirectory, "signal-garden-arabic-dark.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "التبديل إلى الإنجليزية" }).click();
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    await page.goto("/signup");
    await page.getByLabel("Your name").fill("Signal Garden Tester");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create my account" }).click();
    await expect(page.getByRole("status")).toContainText("Check your email");
    if (process.env.DATABASE_URL) {
      const database = new PgClient({ connectionString: process.env.DATABASE_URL });
      await database.connect();
      try {
        const result = await database.query<{ id: string }>(
          'select id from "user" where email = $1',
          [email],
        );
        userId = result.rows[0]?.id;
      } finally {
        await database.end();
      }
    }
    await expect.poll(() => existsSync(verificationFile)).toBeTruthy();
    const verificationLink = readFileSync(verificationFile, "utf8").trim();
    unlinkSync(verificationFile);
    const verificationResponse = await context.request.get(verificationLink);
    expect(verificationResponse.ok()).toBeTruthy();
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Good work deserves better tools." })).toBeVisible();

    const generationResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/generate") &&
        response.request().method() === "POST",
    );
    await page.getByLabel("Describe the internal tool you want to create")
      .fill("Build a renewal tracker for account managers and customer contracts.");
    await page.getByRole("button", { name: "Build my app" }).click();
    const generated = await (await generationResponse).json();
    expect(generated.project?.id).toBeTruthy();
    await expect(page.getByRole("heading", { name: "Renewal radar" })).toBeVisible();

    await page.getByLabel("Company").fill("Signal Garden Test Co");
    await page.getByLabel("Account owner").fill("Alex Morgan");
    await page.getByLabel("Contract value").fill("5000");
    await page.getByLabel("Renewal date").fill("2026-12-25");
    await page.getByLabel("Health").selectOption("On track");
    await page.getByRole("button", { name: "Save record" }).click();
    const testRecordRow = page.getByRole("row", { name: /Signal Garden Test Co/ });
    await expect(testRecordRow).toBeVisible();

    await page.getByLabel("Ask a question about your records or documents")
      .fill("What does Signal Garden Test Co renew for?");
    await page.getByRole("button", { name: "Ask assistant" }).click();
    await expect(page.locator(".assistant-answer"))
      .toContainText("Signal Garden Test Co renews for $5,000.");
    await expect(page.locator(".citation-item"))
      .toContainText("Saved record");

    await page.locator('input[type="file"]').setInputFiles({
      name: "signal-garden-policy.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Early renewal discount: 7%. Contract values over $4,000 require account-manager approval.",
      ),
    });
    await expect(page.getByRole("status"))
      .toContainText("signal-garden-policy.txt indexed");
    await page.getByLabel("Ask a question about your records or documents")
      .fill("What is the early renewal discount in the uploaded policy?");
    await page.getByRole("button", { name: "Ask assistant" }).click();
    await expect(page.locator(".assistant-answer"))
      .toContainText("7% early renewal discount");
    await expect(page.locator(".citation-item"))
      .toContainText("signal-garden-policy.txt");

    await page.locator("#refinement-prompt")
      .fill("Add a short notes field for renewal reviews.");
    await page.getByRole("button", { name: "Preview change" }).click();
    await expect(page.getByText("COMPATIBILITY CHECK PASSED")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Save as version 2" }).click();
    await expect(page.getByText(/VERSION 2/)).toBeVisible();

    await testRecordRow.getByRole("button", { name: "Edit" }).click();
    const editingForm = page.locator(".records-table form.record-form");
    await editingForm.getByLabel("Company").fill("Signal Garden Edited Co");
    await editingForm.getByRole("button", { name: "Update record" }).click();
    const editedRow = page.getByRole("row", { name: /Signal Garden Edited Co/ });
    await expect(editedRow).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await editedRow.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("row", { name: /Signal Garden Edited Co/ })).toHaveCount(0);

    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Connect your private workspace." })).toBeVisible();
    await page.addStyleTag({
      content:
        "#new-token { color: transparent !important; text-shadow: 0 0 8px #163d2b !important; } .token-reveal pre { filter: blur(8px) !important; }",
    });
    await page.getByLabel("Token name").fill("Signal Garden E2E");
    const tokenResponsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/mcp-tokens") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Create token" }).click();
    const tokenResponse = await (await tokenResponsePromise).json();
    const mcpToken = tokenResponse.token as string | undefined;
    expect(mcpToken).toBeTruthy();

    const mcpClient = new Client({ name: "signal-garden-e2e", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL("/api/mcp", baseURL),
      {
        requestInit: {
          headers: { authorization: `Bearer ${mcpToken}` },
        },
      },
    );
    await mcpClient.connect(transport);
    try {
      const appList = await mcpClient.callTool({
        name: "list_apps",
        arguments: {},
      });
      expect(JSON.stringify(appList)).toContain(generated.project.id);
      const proposal = await mcpClient.callTool({
        name: "propose_record",
        arguments: {
          projectId: generated.project.id,
          data: {
            company: "MCP Proposal Co",
            owner: "Sam Rivera",
            value: 3200,
            renewal_date: "2027-01-15",
            status: "On track",
          },
        },
      });
      expect(JSON.stringify(proposal)).toContain("pending_approval");
    } finally {
      await mcpClient.close();
    }

    await page.goto("/approvals");
    await expect(page.getByRole("heading", { name: /Add a record to Renewal radar/ })).toBeVisible();
    await expect(page.locator(".approval-data")).toContainText("MCP Proposal Co");
    await page.getByRole("button", { name: "Approve & save record" }).click();
    await expect(page.getByRole("status"))
      .toContainText("Approved record saved to its app.");
    await page.goto("/audit");
    await expect(page.getByRole("heading", { name: "Action history" })).toBeVisible();
    await expect(page.locator(".audit-list"))
      .toContainText("A record proposal was approved");

    await page.goto("/");
    await page.getByRole("button", { name: "Guest demo" }).click();
    await expect(page.getByRole("heading", { name: "Renewal radar" })).toBeVisible();
    await expect(page.getByLabel("Assistant")).toContainText("guest demo assistant is not connected");
    await expect(page.getByRole("region", { name: "Give your assistant source material." })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Good work deserves better tools." })).toBeVisible();
    await page.screenshot({
      path: join(outputDirectory, "signal-garden-mobile.png"),
      fullPage: true,
    });
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);

    await page.goto("/settings");
    await expect(page.locator("#token-name")).toBeVisible();
    await page.screenshot({
      path: join(outputDirectory, "signal-garden-settings.png"),
      fullPage: true,
    });

  } finally {
    if (userId) {
      await deleteThrowawayAccount(email);
    }
    if (verificationFile) {
      try {
        unlinkSync(verificationFile);
      } catch {
        // The link was already removed after successful verification.
      }
    }
  }
});
