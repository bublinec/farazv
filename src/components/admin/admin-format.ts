import type { CalendarDate } from "@/content/types";
import { formatDate } from "@/lib/calendar";

const timestampFormatter = new Intl.DateTimeFormat("sk-SK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Bratislava"
});

export function formatAdminTimestamp(value: string) {
  return timestampFormatter.format(new Date(value));
}

/** Read-only imports retain invalid source dates instead of repairing or hiding them. */
export function formatRecordDate(
  value: string,
  options: Intl.DateTimeFormatOptions = { year: "numeric" }
): string {
  try {
    return formatDate(value as CalendarDate, options);
  } catch {
    return String(value || "Dátum neuvedený");
  }
}

/** "20. 12. – 27. 12. 2026": the year repeats only when the week crosses it. */
export function formatWeekRange(from: CalendarDate, to: CalendarDate) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${formatRecordDate(
    from,
    sameYear ? { day: "numeric", month: "numeric" } : undefined
  )} – ${formatRecordDate(to)}`;
}
