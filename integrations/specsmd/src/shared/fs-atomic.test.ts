import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LockError, LockTimeoutError } from "./errors.js";
import { isProcessAlive, withLock, writeAtomic } from "./fs-atomic.js";
import {
  cleanupTempDirs,
  makeTempDir,
  transpileShared,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe("writeAtomic", () => {
  it("creates a new file with the given content", async () => {
    const dir = makeTempDir();
    const file = join(dir, "a.txt");
    await writeAtomic(file, "hello");
    expect(readFileSync(file, "utf8")).toBe("hello");
    expect(readdirSync(dir)).toEqual(["a.txt"]);
  });

  it("writes bytes and replaces existing content", async () => {
    const dir = makeTempDir();
    const file = join(dir, "a.bin");
    await writeAtomic(file, "old content that is longer");
    await writeAtomic(file, Uint8Array.from([0, 255, 1]));
    expect([...readFileSync(file)]).toEqual([0, 255, 1]);
  });

  it("applies the requested mode and preserves the mode of an existing file", async () => {
    const dir = makeTempDir();
    const file = join(dir, "run.sh");
    await writeAtomic(file, "#!/bin/sh\n", { mode: 0o755 });
    expect(statSync(file).mode & 0o777).toBe(0o755);
    await writeAtomic(file, "#!/bin/sh\necho\n");
    expect(statSync(file).mode & 0o777).toBe(0o755);
  });

  it("keeps the old content and removes the temporary file when the write is interrupted", async () => {
    const dir = makeTempDir();
    const file = join(dir, "a.txt");
    writeFileSync(file, "OLD");
    await expect(
      writeAtomic(file, "NEW", {
        beforeRename: () => {
          throw new Error("simulated crash");
        },
      }),
    ).rejects.toThrow("simulated crash");
    expect(readFileSync(file, "utf8")).toBe("OLD");
    expect(readdirSync(dir)).toEqual(["a.txt"]);
  });

  it("never exposes a partial file when the process is killed between write and rename", async () => {
    const dir = makeTempDir();
    const target = join(dir, "target.txt");
    writeFileSync(target, "OLD-CONTENT");
    const modules = transpileShared(["errors", "exit-codes", "fs-atomic"]);
    const script = join(modules, "kill-child.mjs");
    writeFileSync(
      script,
      `import { writeAtomic } from "./fs-atomic.js";
await writeAtomic(process.argv[2], "NEW-CONTENT".repeat(100000), {
  beforeRename: () => process.kill(process.pid, "SIGKILL"),
});
`,
    );
    const child = spawnSync(process.execPath, [script, target], {
      encoding: "utf8",
    });
    expect(child.signal).toBe("SIGKILL");
    expect(readFileSync(target, "utf8")).toBe("OLD-CONTENT");
    // EN: A later write succeeds and replaces the target in full.
    // RU: Последующая запись завершается успешно и полностью заменяет целевой файл.
    await writeAtomic(target, "NEW");
    expect(readFileSync(target, "utf8")).toBe("NEW");
  });

  it("fails with the platform error when the directory does not exist", async () => {
    const dir = makeTempDir();
    await expect(
      writeAtomic(join(dir, "missing", "a.txt"), "x"),
    ).rejects.toThrow();
  });
});

describe("isProcessAlive", () => {
  it("detects the current process and a finished one", () => {
    expect(isProcessAlive(process.pid)).toBe(true);
    const finished = spawnSync("true");
    expect(finished.pid).toBeGreaterThan(0);
    expect(isProcessAlive(finished.pid)).toBe(false);
  });
});

describe("withLock", () => {
  it("runs the function exclusively and removes the lock afterwards", async () => {
    const dir = makeTempDir();
    let running = 0;
    let maxRunning = 0;
    const task = async (id: number): Promise<number> =>
      withLock(dir, async () => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        await sleep(30);
        running -= 1;
        return id;
      });
    const results = await Promise.all([task(1), task(2), task(3)]);
    expect(results.sort()).toEqual([1, 2, 3]);
    expect(maxRunning).toBe(1);
    expect(existsSync(join(dir, ".lock"))).toBe(false);
  });

  it("returns the value of synchronous functions", async () => {
    expect(await withLock(makeTempDir(), () => 42)).toBe(42);
  });

  it("releases the lock when the function throws", async () => {
    const dir = makeTempDir();
    await expect(
      withLock(dir, () => {
        throw new Error("inner");
      }),
    ).rejects.toThrow("inner");
    expect(existsSync(join(dir, ".lock"))).toBe(false);
    expect(await withLock(dir, () => "again")).toBe("again");
  });

  it("creates the lock directory when it is missing", async () => {
    const dir = join(makeTempDir(), "nested", "dir");
    expect(await withLock(dir, () => "ok")).toBe("ok");
  });

  it("waits up to the timeout and then fails with a typed error", async () => {
    const dir = makeTempDir();
    expect.assertions(5);
    await withLock(dir, async () => {
      const started = Date.now();
      try {
        await withLock(dir, () => "never", { timeoutMs: 300, pollMs: 20 });
      } catch (error) {
        expect(error).toBeInstanceOf(LockTimeoutError);
        const timeout = error as LockTimeoutError;
        expect(timeout.timeoutMs).toBe(300);
        expect(timeout.holder?.pid).toBe(process.pid);
        expect(Date.now() - started).toBeGreaterThanOrEqual(250);
        expect(timeout.message).toContain(".lock");
      }
    });
  });

  it("acquires the lock when the holder releases it within the timeout", async () => {
    const dir = makeTempDir();
    const order: string[] = [];
    const first = withLock(dir, async () => {
      order.push("first");
      await sleep(150);
    });
    await sleep(20);
    const second = withLock(
      dir,
      () => {
        order.push("second");
      },
      { timeoutMs: 3000, pollMs: 20 },
    );
    await Promise.all([first, second]);
    expect(order).toEqual(["first", "second"]);
  });

  it("replaces a lock whose pid is not alive", async () => {
    const dir = makeTempDir();
    const dead = spawnSync("true").pid;
    writeFileSync(
      join(dir, ".lock"),
      JSON.stringify({
        pid: dead,
        createdAt: new Date().toISOString(),
        token: "old",
      }),
    );
    expect(await withLock(dir, () => "taken", { timeoutMs: 500 })).toBe(
      "taken",
    );
    expect(existsSync(join(dir, ".lock"))).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("replaces a lock with unreadable content", async () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, ".lock"), "not json");
    expect(await withLock(dir, () => "taken", { timeoutMs: 500 })).toBe(
      "taken",
    );
  });

  it("replaces a lock older than staleAfterMs even if the pid is alive", async () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".lock"),
      JSON.stringify({
        pid: process.pid,
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        token: "old",
      }),
    );
    expect(
      await withLock(dir, () => "taken", {
        timeoutMs: 500,
        staleAfterMs: 1000,
      }),
    ).toBe("taken");
  });

  it("does not replace a fresh lock of a live process", async () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, ".lock"),
      JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
        token: "live",
      }),
    );
    await expect(
      withLock(dir, () => "x", { timeoutMs: 150, pollMs: 20 }),
    ).rejects.toBeInstanceOf(LockTimeoutError);
    expect(readFileSync(join(dir, ".lock"), "utf8")).toContain("live");
  });

  it("does not remove a lock that now belongs to somebody else", async () => {
    const dir = makeTempDir();
    await withLock(dir, () => {
      writeFileSync(
        join(dir, ".lock"),
        JSON.stringify({
          pid: process.pid,
          createdAt: new Date().toISOString(),
          token: "other",
        }),
      );
    });
    expect(readFileSync(join(dir, ".lock"), "utf8")).toContain("other");
  });

  it("fails with a typed error when the lock directory cannot be created", async () => {
    const dir = makeTempDir();
    const blocker = join(dir, "file");
    writeFileSync(blocker, "x");
    await expect(
      withLock(join(blocker, "sub"), () => 1),
    ).rejects.toBeInstanceOf(LockError);
    expect(readdirSync(dir)).toEqual(["file"]);
  });

  it.skipIf(process.getuid?.() === 0)(
    "fails with a typed error and no partial state on a read-only directory",
    async () => {
      const dir = makeTempDir();
      chmodSync(dir, 0o555);
      try {
        await expect(withLock(dir, () => 1)).rejects.toBeInstanceOf(LockError);
        expect(readdirSync(dir)).toEqual([]);
      } finally {
        chmodSync(dir, 0o755);
      }
    },
  );

  it("excludes a second process, times out, and recovers after the holder is killed", async () => {
    const dir = makeTempDir();
    const modules = transpileShared(["errors", "exit-codes", "fs-atomic"]);
    const script = join(modules, "hold-lock.mjs");
    writeFileSync(
      script,
      `import { withLock } from "./fs-atomic.js";
await withLock(process.argv[2], async () => {
  process.stdout.write("held\\n");
  await new Promise((resolve) => setTimeout(resolve, 60000));
});
`,
    );
    const holder = spawn(process.execPath, [script, dir], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    try {
      await new Promise<void>((resolve, reject) => {
        holder.stdout.once("data", () => {
          resolve();
        });
        holder.once("error", reject);
        holder.once("exit", () => {
          reject(new Error("holder exited early"));
        });
      });
      const started = Date.now();
      await expect(
        withLock(dir, () => "x", { timeoutMs: 400, pollMs: 25 }),
      ).rejects.toMatchObject({ code: "lock-timeout" });
      expect(Date.now() - started).toBeGreaterThanOrEqual(350);
      const exited = new Promise<void>((resolve) => {
        holder.once("exit", () => {
          resolve();
        });
      });
      holder.kill("SIGKILL");
      await exited;
      // EN: The lock file is left behind by the killed process; it is stale and gets replaced.
      // RU: Файл блокировки остался от убитого процесса; он устарел и заменяется.
      expect(existsSync(join(dir, ".lock"))).toBe(true);
      expect(await withLock(dir, () => "recovered", { timeoutMs: 1000 })).toBe(
        "recovered",
      );
    } finally {
      holder.kill("SIGKILL");
    }
  });
});
