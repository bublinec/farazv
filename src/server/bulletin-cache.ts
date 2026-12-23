import type { Bulletin, CalendarDate } from "@/content/types";
import { addDays, getBulletinWeekStart, getLocalDate } from "@/lib/calendar";

export const bulletinRefreshSeconds = 60 * 60;

export interface BulletinSnapshot {
  bulletins: Bulletin[];
  checkedAt: number;
}

/**
 * One cached query contains three published weeks. Next keeps the last
 * successful result if a timed refresh fails. When Saturday's new key is
 * cold, the preceding window can still contain both weeks we need.
 */
export async function readBulletinWindow(
  now: Date,
  load: (monday: CalendarDate) => Promise<BulletinSnapshot>
) {
  const monday = getBulletinWeekStart(now);
  let snapshot: BulletinSnapshot;
  try {
    snapshot = await load(monday);
  } catch (error) {
    // Only the Saturday evening / Sunday handover warrants another cache
    // lookup. A cold fallback key can itself require a database connection.
    if (getLocalDate(now) >= monday) throw error;

    const previous = await load(addDays(monday, -7));
    // A previous week's intentions are never a substitute for this week's.
    if (!previous.bulletins.some((b) => b.published && b.weekStart === monday))
      throw error;

    return { bulletins: previous.bulletins, staleSince: previous.checkedAt };
  }

  // Allow the first request after expiry to trigger background refresh.
  const age = now.getTime() - snapshot.checkedAt;
  const overdue = age > (bulletinRefreshSeconds + 15 * 60) * 1000;
  return {
    bulletins: snapshot.bulletins,
    staleSince: overdue ? snapshot.checkedAt : undefined
  };
}
