import type { CalendarDate, ScheduleDay } from "@/content/types";
import { addDays } from "./calendar";
import { splitLiturgy } from "./liturgy-day";

export const FEAST_LABELS = {
  obligation: "Prikázaný sviatok",
  solemnity: "Slávnosť"
} as const;

export type Feast = keyof typeof FEAST_LABELS;
/** An empty choice is an ordinary day. */
export type FeastChoice = Feast | "";

export function isFeastChoice(value: unknown): value is FeastChoice {
  return (
    value === "" ||
    (typeof value === "string" && Object.hasOwn(FEAST_LABELS, value))
  );
}

/** Holy days of obligation in Slovakia with a fixed date (Direktórium 2026). */
const FIXED_OBLIGATIONS = new Set([
  "01-01",
  "01-06",
  "06-29",
  "08-15",
  "11-01",
  "12-08",
  "12-25"
]);

/** Gregorian Easter Sunday, anonymous (Meeus) algorithm. */
export function getEasterSunday(year: number): CalendarDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const value = h + l - 7 * m + 114;
  const month = String(Math.floor(value / 31)).padStart(2, "0");
  const day = String((value % 31) + 1).padStart(2, "0");
  return `${year}-${month}-${day}` as CalendarDate;
}

export function isHolyDayOfObligation(date: CalendarDate): boolean {
  if (FIXED_OBLIGATIONS.has(date.slice(5))) return true;
  const easter = getEasterSunday(Number(date.slice(0, 4)));
  // Ascension Thursday and Corpus Christi.
  return date === addDays(easter, 39) || date === addDays(easter, 60);
}

/** The saved day type and the calendar suggest a feast; editors can change it. */
export function suggestFeast(day: ScheduleDay): FeastChoice {
  const type = splitLiturgy(day.liturgy, day.liturgyType).liturgyType ?? "";
  if (/prikázan/iu.test(type) || isHolyDayOfObligation(day.date))
    return "obligation";
  const sunday = new Date(`${day.date}T12:00:00Z`).getUTCDay() === 0;
  return /slávnosť/iu.test(type) && !sunday ? "solemnity" : "";
}
