import { describe, expect, it } from "vitest";
import { deleteNote, NotFoundError, type Note, type NoteStore } from "./notes.js";

function memoryStore(notes: Note[]): NoteStore & { notes: Map<string, Note> } {
  const map = new Map(notes.map((n) => [n.id, n]));
  return {
    notes: map,
    async find(id) {
      return map.get(id);
    },
    async save(note) {
      map.set(note.id, note);
    },
    async remove(id) {
      map.delete(id);
    },
  };
}

describe("deleteNote", () => {
  it("deletes a note of the caller", async () => {
    const store = memoryStore([{ id: "n1", ownerId: "u1", text: "draft" }]);
    await deleteNote(store, "u1", "n1");
    expect(store.notes.has("n1")).toBe(false);
  });

  it("reports a missing note as not found", async () => {
    const store = memoryStore([]);
    await expect(deleteNote(store, "u1", "n9")).rejects.toBeInstanceOf(NotFoundError);
  });
});
