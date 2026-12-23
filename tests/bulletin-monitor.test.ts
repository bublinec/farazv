import assert from "node:assert/strict";
import { test } from "node:test";
import { assertBulletin, verifyBulletin } from "../scripts/verify-bulletin";
import { getPublicWeek } from "../src/lib/calendar";

const published = "<ol><li>Oznam</li></ol>";
const pending = '<ol></ol><div role="status">Pripravujeme</div>';

function render(now: Date, notices = published) {
  const { days } = getPublicWeek([], now, {});
  const schedule = days
    .map(({ date }) => `<section id="day-${date}"></section>`)
    .join("");
  return `${schedule}<section id="tyzdenne-oznamy">${notices}</section>`;
}

test("bulletin monitor follows Bratislava weeks and accepts pending publication", () => {
  for (const iso of [
    "2026-03-28T18:59:59Z",
    "2026-03-28T19:00:00Z",
    "2026-03-29T01:00:00Z",
    "2026-10-24T17:59:59Z",
    "2026-10-24T18:00:00Z",
    "2026-10-25T01:00:00Z",
    "2027-01-01T10:00:00Z"
  ]) {
    const now = new Date(iso);
    assertBulletin(render(now), now);
    assertBulletin(render(now, pending), now);
  }
});

test("the unavailable page, stale data and incomplete weeks fail even on HTTP 200", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const html = render(now);
  const unavailable = "<h2>Rozpis je dočasne nedostupný.</h2>";
  for (const body of [
    `${unavailable}<script>${html}</script>`,
    `<main data-bulletin-stale="true">${html}</main>`,
    html.replace("day-2026-12-23", "day-2026-12-22"),
    html.replace("day-2026-12-23", "missing"),
    html.replace("tyzdenne-oznamy", "missing"),
    render(now, "<ol></ol>"),
    render(new Date("2026-12-16T12:00:00Z"))
  ]) {
    assert.throws(() => assertBulletin(body, now));
  }
});

test("a stale response gets one retry and persistent outages fail", async (t) => {
  const origin = new URL("https://example.test");
  const responses = [
    new Response(`<div data-bulletin-stale></div>${render(new Date())}`),
    new Response(render(new Date())),
    new Response("unavailable", { status: 503 }),
    new Response("<h2>Unavailable</h2>")
  ];
  const probe = t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.href, "https://example.test/farnost/farske-oznamy");
    return responses.shift();
  });
  await verifyBulletin(origin, 0);
  assert.equal(probe.mock.callCount(), 2);
  await assert.rejects(verifyBulletin(origin, 0), /incomplete Mass schedule/);
  assert.equal(probe.mock.callCount(), 4);
});
