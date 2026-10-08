import { INSTRUCTIONS, type ChatRequest, type Provider } from "./provider.js";
import type { Chunk, Retriever } from "./retrieval.js";

export const CONTEXT_CHUNKS = 5;

/**
 * EN: Builds the provider request for a question with the retrieved chunks as context.
 * RU: Строит запрос к поставщику для вопроса с найденными фрагментами в качестве контекста.
 */
export function buildRequest(question: string, chunks: readonly Chunk[]): ChatRequest {
  const context = chunks.map((c) => `Source: ${c.source}\n${c.text}`).join("\n\n");
  return {
    system: `${INSTRUCTIONS}\n\nUse the following context to answer:\n${context}`,
    messages: [{ role: "user", content: question }],
  };
}

/**
 * EN: Answers a question from the most relevant chunks of the workspace index.
 * RU: Отвечает на вопрос по наиболее релевантным фрагментам индекса рабочего пространства.
 */
export async function answer(provider: Provider, retriever: Retriever, question: string): Promise<string> {
  const chunks = await retriever.search(question, CONTEXT_CHUNKS);
  return provider.complete(buildRequest(question, chunks));
}
