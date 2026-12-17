import { describe, expect, it } from "vitest";
import {
  AidlcError,
  EncodingError,
  ExecError,
  ExecTimeoutError,
  FrontmatterError,
  GitError,
  GlobSyntaxError,
  LockError,
  LockTimeoutError,
  UsageError,
  exitCodeOf,
  formatError,
} from "./errors.js";

describe("AidlcError", () => {
  it("carries code, exit code and cause", () => {
    const cause = new Error("root");
    const error = new AidlcError("custom", "message", { cause, exitCode: 5 });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AidlcError");
    expect(error.code).toBe("custom");
    expect(error.exitCode).toBe(5);
    expect(error.cause).toBe(cause);
    expect(error.message).toBe("message");
  });

  it("defaults the exit code to 1", () => {
    expect(new AidlcError("x", "y").exitCode).toBe(1);
  });
});

describe("typed errors", () => {
  it("maps UsageError to exit code 2", () => {
    const error = new UsageError("bad option");
    expect(error.exitCode).toBe(2);
    expect(error.code).toBe("usage");
    expect(error.name).toBe("UsageError");
  });

  it("describes a failed spawn", () => {
    const error = new ExecError(["nope", "--x"], "spawn failed", {
      spawnErrorCode: "ENOENT",
    });
    expect(error.argv).toEqual(["nope", "--x"]);
    expect(error.spawnErrorCode).toBe("ENOENT");
    expect(error.code).toBe("exec");
  });

  it("describes a timeout with partial output", () => {
    const error = new ExecTimeoutError(["sleep", "9"], 100, {
      stdout: "a",
      stderr: "b",
    });
    expect(error.timeoutMs).toBe(100);
    expect(error.stdout).toBe("a");
    expect(error.stderr).toBe("b");
    expect(error.code).toBe("exec-timeout");
    expect(error).toBeInstanceOf(ExecError);
  });

  it("describes a failed git invocation", () => {
    const error = new GitError(["git", "status"], 128, "fatal: x");
    expect(error.status).toBe(128);
    expect(error.stderr).toBe("fatal: x");
    expect(error.code).toBe("git");
  });

  it("describes lock failures", () => {
    const timeout = new LockTimeoutError("/d/.lock", 500, {
      pid: 7,
      createdAt: "2026-10-05T00:00:00Z",
    });
    expect(timeout).toBeInstanceOf(LockError);
    expect(timeout.code).toBe("lock-timeout");
    expect(timeout.holder?.pid).toBe(7);
    expect(timeout.message).toContain("/d/.lock");
    expect(new LockError("cannot create").code).toBe("lock");
  });

  it("describes parse errors with location", () => {
    const parse = new FrontmatterError("unterminated", {
      file: "a.md",
      line: 3,
    });
    expect(parse.file).toBe("a.md");
    expect(parse.line).toBe(3);
    expect(parse.message).toContain("a.md:3");
    const encoding = new EncodingError("a.md");
    expect(encoding.file).toBe("a.md");
    expect(encoding.code).toBe("encoding");
    expect(new GlobSyntaxError("{a", "unclosed brace").pattern).toBe("{a");
  });

  it("allows callers to choose the exit code of a subclass", () => {
    expect(new LockError("x", { exitCode: 5 }).exitCode).toBe(5);
    expect(new GitError(["git"], 1, "", { exitCode: 4 }).exitCode).toBe(4);
  });
});

describe("exitCodeOf", () => {
  it("returns the code of typed errors and 1 otherwise", () => {
    expect(exitCodeOf(new UsageError("x"))).toBe(2);
    expect(exitCodeOf(new AidlcError("a", "b", { exitCode: 6 }))).toBe(6);
    expect(exitCodeOf(new Error("plain"))).toBe(1);
    expect(exitCodeOf("string")).toBe(1);
  });
});

describe("formatError", () => {
  it("renders the cause chain", () => {
    const error = new AidlcError("a", "outer", {
      cause: new Error("inner"),
    });
    expect(formatError(error)).toBe("outer: inner");
  });

  it("renders non-error values", () => {
    expect(formatError("boom")).toBe("boom");
  });
});
