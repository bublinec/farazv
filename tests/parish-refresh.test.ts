import assert from "node:assert/strict";
import test from "node:test";
import { watchParishRefresh } from "../src/lib/parish-refresh";

test("brief switches skip requests, stale tabs refresh once on return", (t) => {
  t.mock.timers.enable({
    apis: ["Date", "setTimeout"],
    now: new Date("2026-12-23T12:00:00Z")
  });
  const page = Object.assign(new EventTarget(), { hidden: false });
  let count = 0;
  const stop = watchParishRefresh(page, () => count++);

  function switchTabs(duration: number) {
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    t.mock.timers.tick(duration);
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
  }

  switchTabs(1_000);
  assert.equal(count, 0);
  switchTabs(5 * 60_000);
  switchTabs(1_000);
  assert.equal(count, 1);
  stop();
  switchTabs(24 * 60 * 60_000);
  assert.equal(count, 1);
});

test("a missed Saturday cutoff refreshes once, then midnight still fires", (t) => {
  t.mock.timers.enable({
    apis: ["Date", "setTimeout"],
    now: new Date("2026-12-26T18:59:59Z")
  });
  const page = Object.assign(new EventTarget(), { hidden: true });
  let count = 0;
  const stop = watchParishRefresh(page, () => count++);

  t.mock.timers.tick(2_000);
  assert.equal(count, 0);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(count, 1);
  t.mock.timers.tick(4 * 60 * 60_000);
  assert.equal(count, 2);
  stop();
});
