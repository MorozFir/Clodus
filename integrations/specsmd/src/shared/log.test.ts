import { afterEach, describe, expect, it, vi } from "vitest";
import { UsageError } from "./errors.js";
import {
  LOG_LEVELS,
  createLogger,
  parseLogLevel,
  resolveLogLevel,
} from "./log.js";

afterEach(() => {
  vi.restoreAllMocks();
});

function capture(level?: Parameters<typeof createLogger>[0]) {
  const lines: string[] = [];
  const logger = createLogger({
    ...level,
    write: (line) => {
      lines.push(line);
    },
  });
  return { lines, logger };
}

describe("resolveLogLevel", () => {
  it("defaults to warn", () => {
    expect(resolveLogLevel(undefined, {})).toBe("warn");
  });

  it("reads AIDLC_LOG_LEVEL", () => {
    expect(resolveLogLevel(undefined, { AIDLC_LOG_LEVEL: "debug" })).toBe(
      "debug",
    );
  });

  it("prefers the command line over the environment", () => {
    expect(resolveLogLevel("error", { AIDLC_LOG_LEVEL: "debug" })).toBe(
      "error",
    );
  });

  it("rejects unknown levels with a usage error", () => {
    expect(() => resolveLogLevel("loud", {})).toThrow(UsageError);
    expect(() => resolveLogLevel(undefined, { AIDLC_LOG_LEVEL: "x" })).toThrow(
      UsageError,
    );
  });

  it("ignores an empty environment value", () => {
    expect(resolveLogLevel(undefined, { AIDLC_LOG_LEVEL: "" })).toBe("warn");
  });
});

describe("parseLogLevel", () => {
  it("accepts every documented level", () => {
    for (const level of LOG_LEVELS) {
      expect(parseLogLevel(level)).toBe(level);
    }
    expect(LOG_LEVELS).toEqual(["debug", "info", "warn", "error"]);
  });
});

describe("createLogger", () => {
  it("filters by level", () => {
    const { lines, logger } = capture({ level: "warn" });
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("warn");
    expect(lines[1]).toContain("error");
  });

  it("logs everything at debug and only errors at error", () => {
    const debug = capture({ level: "debug" });
    debug.logger.debug("d");
    debug.logger.info("i");
    expect(debug.lines).toHaveLength(2);
    const error = capture({ level: "error" });
    error.logger.warn("w");
    expect(error.lines).toHaveLength(0);
  });

  it("defaults to warn", () => {
    const { lines, logger } = capture();
    logger.info("i");
    logger.warn("w");
    expect(lines).toHaveLength(1);
    expect(logger.level).toBe("warn");
  });

  it("renders structured attributes", () => {
    const { lines, logger } = capture({ level: "info" });
    logger.info("indexed", {
      files: 3,
      name: "a b",
      ok: true,
      none: undefined,
    });
    expect(lines[0]).toBe('info: indexed files=3 name="a b" ok=true\n');
  });

  it("terminates each record with a newline", () => {
    const { lines, logger } = capture({ level: "info" });
    logger.info("x");
    expect(lines[0]?.endsWith("\n")).toBe(true);
    expect(lines[0]?.match(/\n/g)).toHaveLength(1);
  });

  it("writes to stderr and never to stdout by default", () => {
    const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    createLogger({ level: "info" }).info("hello");
    expect(err).toHaveBeenCalledTimes(1);
    expect(out).not.toHaveBeenCalled();
  });
});
