import { expect, test } from "vitest";
import { wheelDelta } from "./wheel";

const tick = { deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, altKey: false, shiftKey: false };

test("volume increases upwards and limits large wheel bursts", () => {
  expect(wheelDelta(tick)).toBe(-2);
  expect(wheelDelta({ ...tick, deltaY: -100 })).toBe(2);
  expect(wheelDelta({ ...tick, deltaY: 3000 })).toBe(-10);
});

test("horizontal swipes and modified scrolling do not affect volume", () => {
  expect(wheelDelta({ ...tick, deltaX: 120 })).toBe(0);
  expect(wheelDelta({ ...tick, ctrlKey: true })).toBe(0);
  expect(wheelDelta({ ...tick, shiftKey: true })).toBe(0);
});
