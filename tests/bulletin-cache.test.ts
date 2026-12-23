import assert from "node:assert/strict";
import test from "node:test";
import { getFixtureBulletins } from "../src/content/fixtures";
import { getPublicWeek } from "../src/lib/calendar";
import { readBulletinWindow } from "../src/server/bulletin-cache";
import { publishedCacheOptions } from "../src/server/publication-cache";

const handover = new Date("2026-12-26T19:00:00Z");
const bulletins = getFixtureBulletins("2026-12-21");

test("the public cache key survives midnight and changes at Saturday 20:00 in Bratislava", async () => {
  const keys: string[] = [];
  for (const iso of [
    "2026-12-22T22:59:59Z",
    "2026-12-22T23:00:00Z",
    "2026-12-26T18:59:59Z",
    handover.toISOString(),
    "2026-12-27T23:00:00Z"
  ]) {
    const now = new Date(iso);
    await readBulletinWindow(now, async (monday) => {
      keys.push(monday);
      return { bulletins, checkedAt: now.getTime() };
    });
  }
  assert.deepEqual(keys, [
    "2026-12-21",
    "2026-12-21",
    "2026-12-21",
    "2026-12-28",
    "2026-12-28"
  ]);
});

test("a cold weekend read can reuse an already published upcoming week", async () => {
  const checkedAt = handover.getTime() - 60_000;
  const snapshot = await readBulletinWindow(handover, async (monday) => {
    if (monday === "2026-12-28") throw new Error("offline");
    assert.equal(monday, "2026-12-21");
    return { bulletins, checkedAt };
  });
  assert.equal(snapshot.staleSince, checkedAt);
  const week = getPublicWeek(snapshot.bulletins, handover, {});
  assert.equal(week.bulletin?.weekStart, "2026-12-28");
  assert.equal(week.days[0].date, "2026-12-27");
  assert.equal(week.days.at(-1)?.date, "2027-01-03");
  assert.ok(week.days.every((day) => !day.isRegular));
});

test("missing, private and withdrawn weeks never get replaced with previous announcements", async () => {
  for (const previous of [
    bulletins.slice(0, 2),
    bulletins.map((b) => ({ ...b, published: b.weekStart !== "2026-12-28" }))
  ]) {
    await assert.rejects(
      readBulletinWindow(handover, async (monday) => {
        if (monday === "2026-12-28") throw new Error("offline");
        return { bulletins: previous, checkedAt: handover.getTime() };
      }),
      /offline/
    );
  }
  const empty = await readBulletinWindow(handover, async (monday) => {
    assert.equal(monday, "2026-12-28");
    return { bulletins: [], checkedAt: handover.getTime() };
  });
  assert.deepEqual(empty.bulletins, []);
  assert.equal(empty.staleSince, undefined);
});

test("overdue responses show the last successful check and midweek misses do not retry", async () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const checkedAt = now.getTime() - 76 * 60_000;
  const result = await readBulletinWindow(now, async () => ({
    bulletins,
    checkedAt
  }));
  assert.equal(result.staleSince, checkedAt);
  const fresh = await readBulletinWindow(now, async () => ({
    bulletins,
    checkedAt: now.getTime() - 61 * 60_000
  }));
  assert.equal(fresh.staleSince, undefined);
  let calls = 0;
  await assert.rejects(
    readBulletinWindow(now, async () => {
      calls++;
      throw new Error("offline");
    }),
    /offline/
  );
  assert.equal(calls, 1);
});

test("only related public caches share publication tags", () => {
  const bulletin = publishedCacheOptions("bulletin");
  assert.equal(bulletin.revalidate, 3600);
  const editorial = publishedCacheOptions("article");
  assert.equal(editorial.revalidate, 21600);
  for (const kind of ["news", "notice", "event"] as const) {
    assert.deepEqual(publishedCacheOptions(kind), editorial);
  }
  const tags = ["bulletin", "settings", "page", "article"] as const;
  assert.equal(
    new Set(tags.map((kind) => publishedCacheOptions(kind).tags[0])).size,
    1
  );
  assert.equal(
    new Set(tags.map((kind) => publishedCacheOptions(kind).tags[1])).size,
    4
  );
});
