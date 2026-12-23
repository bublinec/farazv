import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

export const bulletinPath = "/farnost/farske-oznamy";

// Keep the hourly check standalone. Tests compare this independent date check
// with getPublicWeek, including Saturday evening when today is no longer shown.
function firstSunday(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bratislava",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23"
  }).formatToParts(now);
  const part = (name: string) =>
    Number(parts.find(({ type }) => type === name)?.value);
  const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  const weekday = date.getUTCDay();
  const advance = weekday === 6 && part("hour") >= 20;
  date.setUTCDate(date.getUTCDate() - weekday + (advance ? 7 : 0));
  return date;
}

export function assertBulletin(body: string, now = new Date()) {
  // Inspect server-rendered elements, not the embedded Next.js payload.
  const html = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  assert.ok(
    !/<[^>]*\sdata-bulletin-stale\b/i.test(html),
    "Farské oznamy is serving a backup copy"
  );
  const dates = Array.from(
    html.matchAll(/<section\b[^>]*\sid="day-(\d{4}-\d{2}-\d{2})"/g),
    (match) => match[1]
  );
  assert.equal(dates.length, 8, "Missing or incomplete Mass schedule");
  const day = firstSunday(now);
  for (const date of dates) {
    assert.equal(date, day.toISOString().slice(0, 10), "Wrong bulletin week");
    day.setUTCDate(day.getUTCDate() + 1);
  }

  const announcements =
    /<section\b[^>]*\sid="tyzdenne-oznamy"[^>]*>([\s\S]*?)<\/section>/.exec(
      html
    )?.[1];
  assert.ok(
    announcements &&
      (/<ol\b[^>]*>\s*<li\b/.test(announcements) ||
        /<div\b[^>]*\srole="status"/.test(announcements)),
    "Missing announcements or publication-pending message"
  );
}

export async function verifyBulletin(origin: URL, retryDelay = 20_000) {
  async function check() {
    const response = await fetch(new URL(bulletinPath, origin), {
      redirect: "manual",
      signal: AbortSignal.timeout(25_000),
      headers: { "User-Agent": "Farazv-production-check/1.0" }
    });
    assert.equal(response.status, 200, "Bulletin request failed");
    const body = await response.text();
    assertBulletin(body);
    return { response, body };
  }

  try {
    return await check();
  } catch {
    // Give background revalidation a chance before reporting an outage.
    await wait(retryDelay);
    return check();
  }
}

if (import.meta.main) {
  await verifyBulletin(new URL("https://farazv.sk"));
  console.log("PASS Farské oznamy");
}
