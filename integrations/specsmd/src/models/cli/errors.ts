// EN: Error of an invalid command input (bolt id, stage key, option combination); exit code 5.
// RU: Ошибка некорректного входа команды (идентификатор болта, ключ стадии, сочетание опций); код завершения 5.
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";

/**
 * EN: The input of a command is not acceptable for the configuration; the message names the input.
 * RU: Вход команды недопустим для текущей конфигурации; сообщение называет вход.
 */
export class ModelsInputError extends AidlcError {
  constructor(message: string, options: { readonly cause?: unknown } = {}) {
    super("model-input", message, { exitCode: GATE_EXIT.CONFIG, ...options });
  }
}
