// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";

// EN: Command `config init`: writes `memory-bank/git.yaml` with the defaults and the given commit rules.
// RU: Команда `config init`: записывает `memory-bank/git.yaml` со значениями по умолчанию и заданными правилами коммитов.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createConfigCommand(): CommandSpec {
  return {
    name: "config",
    summary: "Project configuration commands",
    subcommands: [
      {
        name: "init",
        summary: "Write memory-bank/git.yaml (refused when it exists)",
        options: {
          "commit-type": {
            type: "string",
            multiple: true,
            description: "Allowed commit type",
            valueName: "type",
          },
          scope: {
            type: "string",
            description: "Commit scope rule",
            valueName: "required|optional",
          },
          "body-required": {
            type: "boolean",
            description: "Require a commit body",
          },
          "forbidden-pattern": {
            type: "string",
            multiple: true,
            description: "Forbidden regular expression",
            valueName: "regex",
          },
          language: {
            type: "string",
            description: "Language of commit texts",
            valueName: "en|ru|any",
          },
          style: {
            type: "string",
            description: "Commit style guidance",
            valueName: "text",
          },
        },
        run: () => {
          throw new NotImplementedError();
        },
      },
    ],
  };
}
