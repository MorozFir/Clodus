import { describe, expect, it } from "vitest";
import {
  EXIT_ERROR,
  EXIT_OK,
  EXIT_USAGE,
  GATE_EXIT,
  SYNC_EXIT,
} from "./exit-codes.js";

// EN: Values are the contract of design sections 3.7 and 7.3.
// RU: Значения - контракт разделов 3.7 и 7.3 технического дизайна.
describe("exit codes", () => {
  it("defines the common codes", () => {
    expect([EXIT_OK, EXIT_ERROR, EXIT_USAGE]).toEqual([0, 1, 2]);
  });

  it("matches the aidlc-sync table (design 3.7)", () => {
    expect(SYNC_EXIT).toEqual({
      OK: 0,
      ERROR: 1,
      USAGE: 2,
      CONFLICT: 3,
      DRIFT: 4,
      PROVENANCE: 5,
      COLLISION: 6,
    });
  });

  it("matches the aidlc-gate table (design 7.3)", () => {
    expect(GATE_EXIT).toEqual({
      PASS: 0,
      ERROR: 1,
      USAGE: 2,
      FAIL: 3,
      TAMPER: 4,
      CONFIG: 5,
      ESCALATE: 6,
      INVALID_INPUT: 7,
    });
  });

  it("keeps the shared codes identical in both tables", () => {
    expect(SYNC_EXIT.OK).toBe(GATE_EXIT.PASS);
    expect(SYNC_EXIT.ERROR).toBe(GATE_EXIT.ERROR);
    expect(SYNC_EXIT.USAGE).toBe(GATE_EXIT.USAGE);
  });

  it("uses unique values inside each table", () => {
    expect(new Set(Object.values(SYNC_EXIT)).size).toBe(7);
    expect(new Set(Object.values(GATE_EXIT)).size).toBe(8);
  });
});
