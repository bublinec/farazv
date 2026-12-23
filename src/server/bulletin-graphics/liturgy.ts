import "server-only";

import type { ScheduleDay } from "@/content/types";
import { splitLiturgy } from "@/lib/liturgy-day";
import { getDailyLiturgy } from "../liturgy";

/**
 * The parish's own day title always wins. Only an empty title is completed from
 * the bishops' conference calendar, and an outage leaves the title out.
 */
export async function completeLiturgy(
  days: ScheduleDay[],
  load: typeof getDailyLiturgy = getDailyLiturgy
): Promise<ScheduleDay[]> {
  return Promise.all(
    days.map(async (day) => {
      if (splitLiturgy(day.liturgy, day.liturgyType).liturgy) return day;
      try {
        const celebration = (await load(day.date)).verses[0]?.celebration;
        return celebration ? { ...day, liturgy: celebration } : day;
      } catch {
        return day;
      }
    })
  );
}
