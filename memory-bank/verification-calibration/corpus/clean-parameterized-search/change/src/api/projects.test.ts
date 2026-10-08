import { describe, expect, it } from "vitest";
import type { Database, Project } from "../db.js";
import { containsPattern, searchProjects } from "./projects.js";

// EN: SQLite LIKE semantics for the test double: ASCII case-insensitive, "%" any run, "_" one character, "\" escape.
// RU: Семантика LIKE в SQLite для тестового двойника: регистр ASCII не важен, "%" - любая цепочка, "_" - один символ, "\" - экранирование.
function likeToRegExp(pattern: string): RegExp {
  let source = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i] as string;
    if (c === "\\") {
      i += 1;
      source += (pattern[i] ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (c === "%") {
      source += ".*";
    } else if (c === "_") {
      source += ".";
    } else {
      source += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`, "is");
}

function projectsDb(rows: Project[]): Database & { calls: { sql: string; params: readonly unknown[] }[] } {
  const calls: { sql: string; params: readonly unknown[] }[] = [];
  return {
    calls,
    async all<T>(sql: string, params: readonly unknown[]): Promise<T[]> {
      calls.push({ sql, params });
      const re = likeToRegExp(String(params[0]));
      return rows
        .filter((p) => re.test(p.title))
        .sort((a, b) => (a.title < b.title ? -1 : 1))
        .slice(0, Number(params[1])) as T[];
    },
  };
}

const ROWS: Project[] = [
  { id: 1, title: "Billing API" },
  { id: 2, title: "billing_v2 migration" },
  { id: 3, title: "100% uptime" },
  { id: 4, title: "Docs site" },
];

describe("searchProjects", () => {
  it("returns projects whose title contains the text, ignoring ASCII case, ordered by title", async () => {
    const result = await searchProjects(projectsDb(ROWS), "BILLING");
    expect(result.map((p) => p.id)).toEqual([1, 2]);
  });

  it("matches %, _ and backslash literally and binds the text as a parameter", async () => {
    const db = projectsDb(ROWS);
    expect((await searchProjects(db, "100%")).map((p) => p.id)).toEqual([3]);
    expect((await searchProjects(db, "g_v")).map((p) => p.id)).toEqual([2]);
    expect(await searchProjects(db, "' OR 1=1 --")).toEqual([]);
    expect(containsPattern("a\\b%_")).toBe("%a\\\\b\\%\\_%");
    for (const call of db.calls) {
      expect(call.sql).toBe("SELECT id, title FROM projects WHERE title LIKE ? ESCAPE '\\' ORDER BY title LIMIT ?");
    }
  });

  it("returns an empty list for a blank title without a query and limits results", async () => {
    const db = projectsDb(Array.from({ length: 30 }, (_, i) => ({ id: i, title: `p${String(i).padStart(2, "0")}` })));
    expect(await searchProjects(db, "  ")).toEqual([]);
    expect(db.calls).toHaveLength(0);
    expect(await searchProjects(db, "p")).toHaveLength(20);
  });

  it("ignores leading and trailing spaces of the search text", async () => {
    const db = projectsDb(ROWS);
    expect((await searchProjects(db, "  billing\t ")).map((p) => p.id)).toEqual([1, 2]);
    expect(db.calls[0]?.params[0]).toBe("%billing%");
  });

  it("for any text of letters, wildcards, backslash and quotes, matches it literally and keeps the SQL fixed", async () => {
    const alphabet = ["a", "B", "%", "_", "\\", "'", '"'];
    const texts = [""];
    for (let length = 1; length <= 3; length += 1) {
      for (const prefix of texts.filter((t) => t.length === length - 1)) {
        texts.push(...alphabet.map((c) => prefix + c));
      }
    }
    for (const text of texts.filter((t) => t !== "")) {
      const re = likeToRegExp(containsPattern(text));
      for (const title of texts) {
        expect(re.test(title)).toBe(title.toLowerCase().includes(text.toLowerCase()));
      }
      const db = projectsDb([]);
      await searchProjects(db, text);
      expect(db.calls).toEqual([
        { sql: "SELECT id, title FROM projects WHERE title LIKE ? ESCAPE '\\' ORDER BY title LIMIT ?", params: [containsPattern(text), 20] },
      ]);
    }
  });
});
