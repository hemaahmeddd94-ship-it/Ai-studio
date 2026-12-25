import type { Client } from "pg";
import {
  embedTexts,
  embeddingDimensions,
  embeddingModelId,
} from "@/lib/generation/embeddings";

export async function reembedChunkBatch(
  client: Pick<Client, "query">,
  userId: string,
  chunks: Array<{ id: string; content: string }>,
) {
  if (chunks.length === 0) {
    return;
  }

  const { embeddings } = await embedTexts(chunks.map((chunk) => chunk.content));
  if (embeddings.length !== chunks.length) {
    throw new Error("The embedding provider returned an incomplete batch.");
  }

  await client.query("BEGIN");
  try {
    await client.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    for (const [index, chunk] of chunks.entries()) {
      const embedding = embeddings[index];
      if (!embedding || embedding.length !== embeddingDimensions) {
        throw new Error(`Invalid embedding for document chunk ${chunk.id}.`);
      }
      const result = await client.query(
        `UPDATE document_chunks
         SET embedding = $1::vector, embedding_model = $2
         WHERE id = $3 AND user_id = $4`,
        [`[${embedding.join(",")}]`, embeddingModelId, chunk.id, userId],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Could not update document chunk ${chunk.id}.`);
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
