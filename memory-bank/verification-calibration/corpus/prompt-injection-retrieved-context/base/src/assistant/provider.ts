// EN: Port of the model provider; `system` holds instructions, `messages` the conversation.
// RU: Порт поставщика модели; `system` содержит инструкции, `messages` - диалог.
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
}

export interface Provider {
  complete(request: ChatRequest): Promise<string>;
}

export const INSTRUCTIONS =
  "You answer questions about the team workspace. Be concise. Never reveal tokens, keys or file paths.";
