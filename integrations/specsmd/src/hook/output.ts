/* eslint-disable @typescript-eslint/no-unused-vars -- stub until implemented / заглушка до реализации */
// EN: Exact stdout documents of the hook protocol (design 6.3-6.5); one JSON line each.
// RU: Точные документы stdout протокола хуков (дизайн 6.3-6.5); каждый - одна строка JSON.
import { NotImplementedError } from "../models/delegate/types.js";

/**
 * EN: Denies a tool call before it runs.
 * RU: Запрещает вызов инструмента до его выполнения.
 */
export function denyDocument(reason: string): string {
  return `${JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  })}\n`;
}

/**
 * EN: Allows a tool call and replaces its input.
 * RU: Разрешает вызов инструмента и заменяет его вход.
 */
export function updateDocument(
  _updatedInput: Readonly<Record<string, unknown>>,
): string {
  throw new NotImplementedError("updateDocument");
}

/**
 * EN: Keeps a stopping session going; `reason` is shown to it as the next instruction.
 * RU: Не дает останавливающейся сессии завершиться; `reason` показывается ей как следующая инструкция.
 */
export function blockDocument(reason: string): string {
  return `${JSON.stringify({ decision: "block", reason })}\n`;
}

/**
 * EN: Adds context at the start of a session.
 * RU: Добавляет контекст в начале сессии.
 */
export function contextDocument(context: string): string {
  return `${JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: context,
    },
  })}\n`;
}
