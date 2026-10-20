// EN: Reader of the question events of `events.jsonl`: folds the lines of each question into its state.
// RU: Чтение событий вопросов из `events.jsonl`: сворачивает строки каждого вопроса в его состояние.
import { NotImplementedError, type QuestionLog } from "./types.js";

/**
 * EN: Reads `memory-bank/intents/<intent>/events.jsonl` under `root` and folds the question lines; unreadable lines and
 * EN: orphan lines are skipped with a warning.
 * RU: Читает `memory-bank/intents/<intent>/events.jsonl` внутри `root` и сворачивает строки вопросов; нечитаемые и
 * RU: осиротевшие строки пропускаются с предупреждением.
 */
export const readQuestionLog: (
  root: string,
  intent: string,
) => Promise<QuestionLog> = () =>
  Promise.reject(new NotImplementedError("readQuestionLog"));
