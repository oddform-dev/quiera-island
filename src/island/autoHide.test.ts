import { expect, test } from "vitest";
import { canTuck, edgeTarget } from "./autoHide";
import { targetBox } from "./geometry";

test("only inactive compact surfaces can retract", () => {
  expect(canTuck("idle", false, false)).toBe(false);
  expect(canTuck("idle", true, true)).toBe(false);
  expect(canTuck("idle", true, false)).toBe(true);
  expect(canTuck("activity", true, false)).toBe(true);
  for (const surface of ["hidden", "expanded", "launcher", "peek"] as const) {
    expect(canTuck(surface, true, false)).toBe(false);
  }
});

test("invisible trigger is centred on the top edge at any window width", () => {
  for (const width of [680, 900, 1280]) {
    const box = targetBox(edgeTarget(), width, 0)!;
    expect(box.x + box.width / 2).toBe(width / 2);
    expect([box.y, box.height]).toEqual([0, 4]);
  }
});
