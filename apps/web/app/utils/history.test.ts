import { describe, expect, test } from "bun:test";
import { createHistory, push, redo, replace, undo } from "./history.ts";

describe("history", () => {
  test("undo and redo walk the stack", () => {
    let h = push(push(createHistory(1), 2), 3);
    h = undo(h);
    expect(h.present).toBe(2);
    h = undo(h);
    expect(h.present).toBe(1);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe(2);
  });

  test("push clears the redo stack", () => {
    const h = push(undo(push(createHistory("a"), "b")), "c");
    expect(h.future).toEqual([]);
    expect(h.past).toEqual(["a"]);
  });

  test("replace does not add an undo step", () => {
    const h = replace(push(createHistory(1), 2), 3);
    expect(h.past).toEqual([1]);
    expect(undo(h).present).toBe(1);
  });
});
