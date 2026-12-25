import type { CalendarDate } from "@/content/types";
import { addDays } from "./calendar";

/** A mistyped year is worth correcting only for a date that comes soon. */
const SOON_DAYS = 120;

/**
 * A poster whose last day has passed never reaches the homepage. When only the
 * year looks wrong, the same day in the coming months is suggested.
 */
export function checkPosterExpiry(
  expiresOn: string | undefined,
  today: CalendarDate
): { suggestion?: CalendarDate } | null {
  // The last day itself is still shown.
  if (!expiresOn || expiresOn >= today) return null;
  // A year being typed passes through 0002, 0020 and 0202.
  if (expiresOn < "1000") return null;

  const year = Number(today.slice(0, 4));
  const suggestion = [year, year + 1]
    .map((value) => `${value}${expiresOn.slice(-6)}` as CalendarDate)
    .find(
      (date) =>
        isRealDate(date) && date >= today && date <= addDays(today, SOON_DAYS)
    );
  return suggestion ? { suggestion } : {};
}

function isRealDate(date: CalendarDate): boolean {
  try {
    return addDays(date, 0) === date;
  } catch {
    return false;
  }
}
