import { expect, test } from "bun:test";
import { nextPath } from "./next-path.ts";

test("only leads to pages of this app", () => {
  expect(nextPath("/projects/1?view=3d")).toBe("/projects/1?view=3d");
  for (const elsewhere of [
    undefined,
    ["/a"],
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
  ])
    expect(nextPath(elsewhere)).toBe("/");
});
