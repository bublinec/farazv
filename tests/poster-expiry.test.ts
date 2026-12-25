import assert from "node:assert/strict";
import test from "node:test";
import type { CalendarDate } from "../src/content/types";
import { checkPosterExpiry } from "../src/lib/poster-expiry";

const today = "2026-12-25" as CalendarDate;

test("a poster ending today or later, or without an end, needs no warning", () => {
  for (const date of [undefined, "", "0202-12-30", "2026-12-25", "2026-12-30"])
    assert.equal(checkPosterExpiry(date, today), null);
});

test("a mistyped year suggests the same day that comes soon", () => {
  assert.deepEqual(checkPosterExpiry("2025-12-30", today), {
    suggestion: "2026-12-30"
  });
  assert.deepEqual(checkPosterExpiry("2026-01-06", today), {
    suggestion: "2027-01-06"
  });
});

test("an event that is simply over gets a warning without a guess", () => {
  assert.deepEqual(checkPosterExpiry("2026-09-10", today), {});
  assert.deepEqual(
    checkPosterExpiry("2024-02-29", "2026-12-25" as CalendarDate),
    {}
  );
});
