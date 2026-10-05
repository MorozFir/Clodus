import { describe, expect, it } from "vitest";
import {
  type CliIo,
  type CliSpec,
  type CommandContext,
  type CommandOutcome,
  renderHelp,
  runCli,
} from "./cli.js";
import { AidlcError, UsageError } from "./errors.js";
import { GATE_EXIT } from "./exit-codes.js";

interface Captured {
  readonly io: CliIo;
  readonly out: () => string;
  readonly err: () => string;
}

function capture(env: Record<string, string | undefined> = {}): Captured {
  let out = "";
  let err = "";
  return {
    io: {
      stdout: (text) => {
        out += text;
      },
      stderr: (text) => {
        err += text;
      },
      env,
      cwd: "/work",
    },
    out: () => out,
    err: () => err,
  };
}

type Handler = (
  ctx: CommandContext,
) => CommandOutcome | undefined | Promise<CommandOutcome | undefined>;

function makeSpec(overrides: { run?: Handler; version?: string } = {}): {
  spec: CliSpec;
  calls: CommandContext[];
} {
  const calls: CommandContext[] = [];
  const record =
    (inner?: Handler): Handler =>
    (ctx) => {
      calls.push(ctx);
      return inner?.(ctx);
    };
  const spec: CliSpec = {
    name: "tool",
    summary: "Test tool",
    resultSchema: "tool-result/v1",
    ...(overrides.version === undefined ? {} : { version: overrides.version }),
    commands: [
      {
        name: "status",
        summary: "Show status",
        options: {
          bolt: {
            type: "string",
            description: "Bolt id",
            required: true,
            valueName: "id",
          },
          verbose: { type: "boolean", short: "v", description: "Verbose" },
        },
        run: record(
          overrides.run ??
            (() => ({ result: { bolt: "b1" }, text: "all good" })),
        ),
      },
      {
        name: "patch",
        summary: "Patch operations",
        subcommands: [
          {
            name: "record",
            summary: "Record a patch",
            positionals: [
              { name: "patch-id", description: "Patch id", required: true },
            ],
            options: {
              files: {
                type: "string",
                multiple: true,
                description: "Target file",
              },
              summary: { type: "string", description: "Summary" },
            },
            run: record(),
          },
          { name: "list", summary: "List patches", run: record() },
        ],
      },
      {
        name: "conflict",
        summary: "Conflict handling",
        options: { test: { type: "string", description: "Test id" } },
        run: record(() => ({ text: "conflict" })),
        subcommands: [
          {
            name: "resolve",
            summary: "Resolve",
            options: {
              as: {
                type: "string",
                choices: ["test-wrong", "spec-wrong"],
                description: "Resolution",
                required: true,
              },
            },
            run: record(),
          },
        ],
      },
      {
        name: "upgrade",
        summary: "Upgrade",
        options: {
          source: {
            type: "string",
            choices: ["git", "npm", "dir"],
            description: "Source",
          },
          "dry-run": { type: "boolean", description: "Plan only" },
        },
        run: record(),
      },
    ],
  };
  return { spec, calls };
}

describe("usage errors (exit 2)", () => {
  it("prints usage to stderr and exits 2 for an unknown option", async () => {
    const { spec, calls } = makeSpec();
    const c = capture();
    const code = await runCli(spec, ["status", "--bolt", "b1", "--nope"], c.io);
    expect(code).toBe(2);
    expect(c.out()).toBe("");
    expect(c.err()).toContain("--nope");
    expect(c.err()).toContain("Usage: tool status");
    expect(calls).toHaveLength(0);
  });

  it("rejects an unknown command", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["bogus"], c.io)).toBe(2);
    expect(c.err()).toContain("bogus");
    expect(c.err()).toContain("Usage: tool");
    expect(c.out()).toBe("");
  });

  it("rejects missing sub-commands and no arguments", async () => {
    const { spec } = makeSpec();
    const noArgs = capture();
    expect(await runCli(spec, [], noArgs.io)).toBe(2);
    expect(noArgs.err()).toContain("Usage: tool");
    const group = capture();
    expect(await runCli(spec, ["patch"], group.io)).toBe(2);
    expect(group.err()).toContain("record");
  });

  it("rejects a missing option value", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt"], c.io)).toBe(2);
    expect(c.err()).toContain("--bolt");
  });

  it("rejects a missing required option", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["status"], c.io)).toBe(2);
    expect(c.err()).toContain("--bolt");
  });

  it("rejects a missing required positional", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["patch", "record"], c.io)).toBe(2);
    expect(c.err()).toContain("patch-id");
  });

  it("rejects unexpected positionals", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b", "extra"], c.io)).toBe(
      2,
    );
    expect(c.err()).toContain("extra");
  });

  it("rejects a value outside the declared choices", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["upgrade", "--source", "ftp"], c.io)).toBe(2);
    expect(c.err()).toContain("ftp");
    expect(c.err()).toContain("git");
  });

  it("rejects a value given to a boolean option", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["upgrade", "--dry-run=yes"], c.io)).toBe(2);
  });

  it("rejects an invalid log level", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(
      await runCli(
        spec,
        ["status", "--bolt", "b", "--log-level", "loud"],
        c.io,
      ),
    ).toBe(2);
    expect(c.err()).toContain("loud");
  });

  it("emits a JSON error object on stdout in --json mode and details on stderr", async () => {
    const { spec } = makeSpec();
    const c = capture();
    const code = await runCli(spec, ["status", "--json", "--nope"], c.io);
    expect(code).toBe(2);
    const parsed = JSON.parse(c.out()) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      schema: "tool-result/v1",
      ok: false,
      exit_code: 2,
    });
    expect((parsed.error as { code: string }).code).toBe("usage");
    expect(c.out().trim().split("\n")).toHaveLength(1);
    expect(c.err()).toContain("--nope");
  });
});

describe("help and version", () => {
  it("prints top-level help to stdout with exit 0", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["--help"], c.io)).toBe(0);
    expect(c.out()).toContain("Usage: tool <command>");
    expect(c.out()).toContain("status");
    expect(c.out()).toContain("Show status");
    expect(c.err()).toBe("");
  });

  it("prints command help including options", async () => {
    const { spec, calls } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["status", "--help"], c.io)).toBe(0);
    expect(c.out()).toContain("Usage: tool status");
    expect(c.out()).toContain("--bolt <id>");
    expect(c.out()).toContain("-v, --verbose");
    expect(c.out()).toContain("--json");
    expect(c.out()).toContain("--log-level");
    expect(calls).toHaveLength(0);
  });

  it("prints group help listing sub-commands", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["patch", "-h"], c.io)).toBe(0);
    expect(c.out()).toContain("record");
    expect(c.out()).toContain("list");
  });

  it("prints the version when declared", async () => {
    const { spec } = makeSpec({ version: "1.2.3" });
    const c = capture();
    expect(await runCli(spec, ["--version"], c.io)).toBe(0);
    expect(c.out().trim()).toBe("1.2.3");
  });

  it("renders help as a pure function", () => {
    const { spec } = makeSpec();
    expect(renderHelp(spec, ["upgrade"])).toContain("--source <git|npm|dir>");
  });
});

describe("dispatch", () => {
  it("passes parsed options and positionals to the handler", async () => {
    const { spec, calls } = makeSpec();
    const c = capture();
    const code = await runCli(
      spec,
      [
        "patch",
        "record",
        "symbolic-ids",
        "--files",
        "a.md",
        "--files",
        "b.md",
        "--summary",
        "s",
      ],
      c.io,
    );
    expect(code).toBe(0);
    const ctx = calls[0];
    expect(ctx?.command).toEqual(["patch", "record"]);
    expect(ctx?.positionals).toEqual(["symbolic-ids"]);
    expect(ctx?.getStrings("files")).toEqual(["a.md", "b.md"]);
    expect(ctx?.getString("summary")).toBe("s");
    expect(ctx?.getString("missing")).toBeUndefined();
    expect(ctx?.cwd).toBe("/work");
  });

  it("supports short options and boolean flags", async () => {
    const { spec, calls } = makeSpec();
    const c = capture();
    await runCli(spec, ["status", "--bolt=b1", "-v"], c.io);
    expect(calls[0]?.getFlag("verbose")).toBe(true);
    expect(calls[0]?.requireString("bolt")).toBe("b1");
    expect(calls[0]?.getFlag("json")).toBe(false);
  });

  it("lets a command with a handler also own sub-commands", async () => {
    const { spec, calls } = makeSpec();
    const own = capture();
    expect(await runCli(spec, ["conflict", "--test", "t1"], own.io)).toBe(0);
    expect(own.out()).toBe("conflict\n");
    expect(calls[0]?.command).toEqual(["conflict"]);
    const sub = capture();
    expect(
      await runCli(spec, ["conflict", "resolve", "--as", "spec-wrong"], sub.io),
    ).toBe(0);
    expect(calls[1]?.command).toEqual(["conflict", "resolve"]);
    expect(calls[1]?.getString("as")).toBe("spec-wrong");
  });

  it("accepts global options before or after the command", async () => {
    const { spec, calls } = makeSpec();
    const a = capture();
    await runCli(spec, ["status", "--bolt", "b", "--json"], a.io);
    const b = capture();
    await runCli(spec, ["status", "--json", "--bolt", "b"], b.io);
    expect(calls).toHaveLength(2);
    expect(a.out()).toBe(b.out());
  });

  it("awaits asynchronous handlers", async () => {
    const { spec } = makeSpec({
      run: async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return { text: "late" };
      },
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], c.io)).toBe(0);
    expect(c.out()).toBe("late\n");
  });
});

describe("results", () => {
  it("prints text to stdout in plain mode", async () => {
    const { spec } = makeSpec();
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b1"], c.io)).toBe(0);
    expect(c.out()).toBe("all good\n");
    expect(c.err()).toBe("");
  });

  it("prints a single result object in --json mode", async () => {
    const { spec } = makeSpec({
      run: () => ({
        result: { bolt: "b1", decision: "done", ok: "ignored", exit_code: 99 },
      }),
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b1", "--json"], c.io)).toBe(
      0,
    );
    expect(c.out().endsWith("\n")).toBe(true);
    const parsed = JSON.parse(c.out()) as Record<string, unknown>;
    expect(parsed).toEqual({
      schema: "tool-result/v1",
      command: "status",
      ok: true,
      exit_code: 0,
      bolt: "b1",
      decision: "done",
    });
    expect(Object.keys(parsed).slice(0, 4)).toEqual([
      "schema",
      "command",
      "ok",
      "exit_code",
    ]);
  });

  it("maps a handler exit code to ok:false and the process exit code", async () => {
    const { spec } = makeSpec({
      run: () => ({ exitCode: GATE_EXIT.FAIL, result: { reasons: ["red"] } }),
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b", "--json"], c.io)).toBe(
      3,
    );
    expect(JSON.parse(c.out())).toMatchObject({
      ok: false,
      exit_code: 3,
      reasons: ["red"],
    });
    const plain = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], plain.io)).toBe(3);
  });

  it("maps typed errors to their exit code, message on stderr", async () => {
    const { spec } = makeSpec({
      run: () => {
        throw new AidlcError("config", "verification.yaml is missing", {
          exitCode: GATE_EXIT.CONFIG,
        });
      },
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], c.io)).toBe(5);
    expect(c.err()).toContain("verification.yaml is missing");
    expect(c.out()).toBe("");
  });

  it("puts ok:false, the exit code and the error in the --json result of a failing command", async () => {
    const { spec } = makeSpec({
      run: () => {
        throw new AidlcError("config", "verification.yaml is missing", {
          exitCode: 5,
        });
      },
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b", "--json"], c.io)).toBe(
      5,
    );
    expect(c.out().trim().split("\n")).toHaveLength(1);
    expect(JSON.parse(c.out())).toEqual({
      schema: "tool-result/v1",
      command: "status",
      ok: false,
      exit_code: 5,
      error: { code: "config", message: "verification.yaml is missing" },
    });
    expect(c.err()).toContain("verification.yaml is missing");
  });

  it("maps usage errors thrown by a handler to exit 2", async () => {
    const { spec } = makeSpec({
      run: () => {
        throw new UsageError("invalid phase transition");
      },
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], c.io)).toBe(2);
    expect(c.err()).toContain("invalid phase transition");
  });

  it("maps unexpected errors to exit 1 without leaking the stack by default", async () => {
    const { spec } = makeSpec({
      run: () => {
        throw new Error("boom");
      },
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], c.io)).toBe(1);
    expect(c.err()).toContain("internal error: boom");
    expect(c.err()).not.toContain("at ");
    const debug = capture();
    await runCli(
      spec,
      ["status", "--bolt", "b", "--log-level", "debug"],
      debug.io,
    );
    expect(debug.err()).toContain("Error: boom");
  });

  it("maps rejected promises the same way", async () => {
    const { spec } = makeSpec({
      run: () =>
        Promise.reject(new AidlcError("x", "async failure", { exitCode: 4 })),
    });
    const c = capture();
    expect(await runCli(spec, ["status", "--bolt", "b"], c.io)).toBe(4);
    expect(c.err()).toContain("async failure");
  });
});

describe("logging", () => {
  const logging: Handler = (ctx) => {
    ctx.logger.debug("debug line");
    ctx.logger.info("info line");
    ctx.logger.warn("warn line");
    return { text: "done" };
  };

  it("defaults to warn and writes only to stderr", async () => {
    const { spec } = makeSpec({ run: logging });
    const c = capture();
    await runCli(spec, ["status", "--bolt", "b"], c.io);
    expect(c.err()).toContain("warn line");
    expect(c.err()).not.toContain("info line");
    expect(c.out()).toBe("done\n");
  });

  it("honours --log-level", async () => {
    const { spec } = makeSpec({ run: logging });
    const c = capture();
    await runCli(spec, ["status", "--bolt", "b", "--log-level", "debug"], c.io);
    expect(c.err()).toContain("debug line");
    expect(c.out()).toBe("done\n");
  });

  it("honours AIDLC_LOG_LEVEL and lets the option win", async () => {
    const { spec } = makeSpec({ run: logging });
    const env = capture({ AIDLC_LOG_LEVEL: "info" });
    await runCli(spec, ["status", "--bolt", "b"], env.io);
    expect(env.err()).toContain("info line");
    expect(env.err()).not.toContain("debug line");
    const both = capture({ AIDLC_LOG_LEVEL: "info" });
    await runCli(
      spec,
      ["status", "--bolt", "b", "--log-level", "error"],
      both.io,
    );
    expect(both.err()).not.toContain("warn line");
  });

  it("keeps stdout of --json clean of log lines", async () => {
    const { spec } = makeSpec({ run: logging });
    const c = capture();
    await runCli(
      spec,
      ["status", "--bolt", "b", "--json", "--log-level", "debug"],
      c.io,
    );
    expect(() => {
      JSON.parse(c.out());
    }).not.toThrow();
    expect(c.err()).toContain("debug line");
  });
});
