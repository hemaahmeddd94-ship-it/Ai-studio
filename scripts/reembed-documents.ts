import { loadEnvConfig } from "@next/env";
import { Client } from "pg";
import { embeddingModelId } from "../src/lib/generation/embeddings";
import { reembedChunkBatch } from "../src/lib/generation/reembed";

loadEnvConfig(process.cwd());

const batchSize = 16;

async function reembedDocuments() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is required to re-embed stored documents.");
  }
  if (!process.env.MIGRATION_DATABASE_URL) {
    throw new Error(
      "MIGRATION_DATABASE_URL is required to re-embed documents across accounts.",
    );
  }

  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();

  let updated = 0;
  try {
    const { rows: users } = await client.query<{ id: string }>(
      `SELECT id FROM "user" ORDER BY id`,
    );
    for (const user of users) {
      while (true) {
        await client.query("BEGIN");
        let rows;
        try {
          await client.query("SELECT set_config('app.user_id', $1, true)", [
            user.id,
          ]);
          ({ rows } = await client.query<{ id: string; content: string }>(
            `SELECT id, content
             FROM document_chunks
             WHERE user_id = $1 AND embedding_model <> $2
             ORDER BY id
             LIMIT $3`,
            [user.id, embeddingModelId, batchSize],
          ));
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        }
        if (rows.length === 0) {
          break;
        }

        await reembedChunkBatch(client, user.id, rows);
        updated += rows.length;
        console.info(`Re-embedded ${updated} document chunks.`);
      }
    }

    console.info(`Re-embedding complete: ${updated} chunks updated.`);
  } finally {
    await client.end();
  }
}

reembedDocuments().catch((error: unknown) => {
  console.error("Document re-embedding failed.", error);
  process.exitCode = 1;
});
