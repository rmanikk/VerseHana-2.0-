import test from "node:test";
import assert from "node:assert/strict";
import { watchedStep, qualifies } from "../src/components/flows/watch.ts";

test("opening, pausing, stalling, seeking and background gaps add no time", () => {
  for (const args of [
    [0, 0, true],
    [0.25, 0.25, false],
    [0, 0.25, true],
    [6, 0.25, true],
    [-2, 0.25, true],
    [5, 5, true],
  ]) {
    assert.equal(watchedStep(...args), 0);
  }
});
test("credit is bounded by progress and elapsed time", () => {
  assert.equal(watchedStep(0.25, 0.3, true), 0.25);
  assert.equal(watchedStep(0.3, 0.25, true), 0.25);
});
test("require three seconds or the complete known shorter duration", () => {
  for (const duration of [null, 0, 3, 30, 1.5]) {
    const threshold = duration === 1.5 ? 1.5 : 3;
    assert.equal(qualifies(threshold - 0.01, duration), false);
    assert.equal(qualifies(threshold, duration), true);
  }
});
