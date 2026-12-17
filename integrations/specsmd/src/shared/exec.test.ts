import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ExecError, ExecTimeoutError } from "./errors.js";
import { exec, execOk } from "./exec.js";
import { cleanupTempDirs, makeTempDir } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const META =
  "a; echo injected && $(touch hacked) `touch hacked2` | cat > hacked3 *";

describe("exec", () => {
  it("passes shell metacharacters literally and reports the full result", async () => {
    const dir = makeTempDir();
    const result = await exec(["printf", "%s", META], { cwd: dir });
    expect(result.stdout).toBe(META);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.signal).toBeNull();
    expect(result.argv).toEqual(["printf", "%s", META]);
    expect(typeof result.durationMs).toBe("number");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    for (const name of ["hacked", "hacked2", "hacked3", "injected"]) {
      expect(existsSync(join(dir, name))).toBe(false);
    }
  });

  it("does not expand globs or variables in arguments", async () => {
    const result = await exec(["printf", "%s|%s", "*", "$HOME"]);
    expect(result.stdout).toBe("*|$HOME");
  });

  it("returns a non-zero status as a result", async () => {
    const result = await exec(["sh", "-c", "echo out; echo err >&2; exit 7"]);
    expect(result.status).toBe(7);
    expect(result.stdout).toBe("out\n");
    expect(result.stderr).toBe("err\n");
  });

  it("captures raw bytes", async () => {
    const result = await exec(["printf", "\\377\\376a"]);
    expect([...result.stdoutBytes]).toEqual([0xff, 0xfe, 0x61]);
  });

  it("feeds stdin", async () => {
    const result = await exec(["cat"], { input: "hello" });
    expect(result.stdout).toBe("hello");
    const binary = await exec(["cat"], { input: Uint8Array.from([1, 2, 255]) });
    expect([...binary.stdoutBytes]).toEqual([1, 2, 255]);
  });

  it("honours cwd and env, and unsets variables mapped to undefined", async () => {
    const dir = makeTempDir();
    const cwd = await exec(["pwd", "-P"], { cwd: dir });
    expect(cwd.stdout.trim()).toMatch(/aidlc-test-/);
    const env = await exec(
      ["sh", "-c", 'printf "%s|%s" "$AIDLC_X" "${PATH+set}"'],
      {
        env: { AIDLC_X: "1" },
      },
    );
    expect(env.stdout).toBe("1|set");
    const unset = await exec(["sh", "-c", 'printf "%s" "${AIDLC_X-unset}"'], {
      env: { AIDLC_X: undefined },
    });
    expect(unset.stdout).toBe("unset");
  });

  it("reports a signal termination", async () => {
    const result = await exec(["sh", "-c", "kill -TERM $$"]);
    expect(result.status).toBeNull();
    expect(result.signal).toBe("SIGTERM");
  });

  it("throws a typed error when the program does not exist", async () => {
    await expect(exec(["aidlc-no-such-program-xyz"])).rejects.toMatchObject({
      name: "ExecError",
      spawnErrorCode: "ENOENT",
      argv: ["aidlc-no-such-program-xyz"],
    });
  });

  it("rejects an empty command", async () => {
    await expect(exec([])).rejects.toBeInstanceOf(ExecError);
  });

  it("kills the whole process group on timeout and throws a typed error", async () => {
    const started = Date.now();
    expect.assertions(7);
    try {
      await exec(["sh", "-c", "sleep 30 & echo $!; wait"], { timeoutMs: 400 });
    } catch (error) {
      expect(error).toBeInstanceOf(ExecTimeoutError);
      const timeout = error as ExecTimeoutError;
      expect(timeout.timeoutMs).toBe(400);
      expect(timeout.argv[0]).toBe("sh");
      expect(Date.now() - started).toBeLessThan(10_000);
      const childPid = Number.parseInt(timeout.stdout.trim(), 10);
      expect(Number.isInteger(childPid)).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(() => process.kill(childPid, 0)).toThrow();
      expect(timeout.code).toBe("exec-timeout");
    }
  });

  it("stops a command that exceeds the output limit", async () => {
    await expect(
      exec(["sh", "-c", "yes | head -c 5000000"], { maxBufferBytes: 1000 }),
    ).rejects.toMatchObject({ code: "exec-output-limit" });
  });
});

describe("execOk", () => {
  it("returns the result for status 0", async () => {
    expect((await execOk(["true"])).status).toBe(0);
  });

  it("throws ExecError with output for a non-zero status", async () => {
    await expect(
      execOk(["sh", "-c", "echo bad >&2; exit 3"]),
    ).rejects.toMatchObject({
      name: "ExecError",
      status: 3,
      stderr: "bad\n",
    });
  });
});
