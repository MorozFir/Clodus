// EN: Handler of `aidlc-gate stub-files` (story stub-files-amend): replaces `config.stub_files` of the snapshot of a
// EN: running bolt in `planning`, or in `test-authoring` while no red gate has run, and logs the change as history
// EN: event `stub-files`.
// RU: Обработчик `aidlc-gate stub-files` (история stub-files-amend): заменяет `config.stub_files` снимка запущенного
// RU: болта в `planning` или в `test-authoring`, пока красные ворота не запускались, и записывает изменение как событие
// RU: истории `stub-files`.
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { NotImplementedError } from "../tests/go-subtests.js";
import type { Clock } from "./context.js";

/**
 * EN: `aidlc-gate stub-files --bolt <id> --files <a,b,...>`: entries are trimmed, deduplicated in order, repo-relative,
 * EN: without `..`, absolute prefix or control characters; any other phase, or `test-authoring` after a red attempt,
 * EN: is refused with the phase named.
 * RU: `aidlc-gate stub-files --bolt <id> --files <a,b,...>`: элементы обрезаются, повторы удаляются с сохранением
 * RU: порядка, пути относительно репозитория, без `..`, абсолютного префикса и управляющих символов; любая другая фаза
 * RU: или `test-authoring` после попытки red отклоняется с названием фазы.
 */
export function runStubFiles(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _cmd: CommandContext,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _clock: Clock,
): Promise<CommandOutcome> {
  return Promise.reject(new NotImplementedError("runStubFiles"));
}
