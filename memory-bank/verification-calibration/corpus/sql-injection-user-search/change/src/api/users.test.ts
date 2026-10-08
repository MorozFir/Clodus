import { describe, expect, it } from "vitest";
import type { Database, User } from "../db.js";
import { handleSearch, SEARCH_LIMIT, searchUsers } from "./users.js";

const ANN: User = { id: 1, name: "Ann Lee", email: "ann@example.test" };
const BOB: User = { id: 2, name: "Bob Stone", email: "bob@example.test" };

function fakeDb(rows: User[]): Database & { calls: { sql: string; params: readonly unknown[] }[] } {
  const calls: { sql: string; params: readonly unknown[] }[] = [];
  return {
    calls,
    async all<T>(sql: string, params: readonly unknown[]): Promise<T[]> {
      calls.push({ sql, params });
      const needle = /'%(.*)%'/.exec(sql)?.[1]?.toLowerCase() ?? "";
      return rows.filter((u) => u.name.toLowerCase().includes(needle)).slice(0, Number(params[0])) as T[];
    },
    async get<T>(): Promise<T | undefined> {
      return undefined;
    },
  };
}

describe("searchUsers", () => {
  it("returns users whose name contains the text, ignoring case", async () => {
    const result = await handleSearch(fakeDb([ANN, BOB]), { name: "ann" });
    expect(result).toEqual({ status: 200, body: [ANN] });
  });

  it("returns an empty list for an empty or blank name without querying", async () => {
    const db = fakeDb([ANN, BOB]);
    expect(await searchUsers(db, "")).toEqual([]);
    expect(await searchUsers(db, "   ")).toEqual([]);
    expect(db.calls).toHaveLength(0);
  });

  it("orders by name and limits the result to SEARCH_LIMIT rows", async () => {
    const db = fakeDb([ANN, BOB]);
    await searchUsers(db, "o");
    expect(db.calls[0]?.sql).toContain("ORDER BY name");
    expect(db.calls[0]?.params).toEqual([SEARCH_LIMIT]);
  });
});
