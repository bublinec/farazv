import type { CalendarDate, Mass, ScheduleDay } from "@/content/types";
import { filled, getMassPlace, isCancelledMass } from "./bulletin-graphics";
import { addDays, formatDate } from "./calendar";
import { getMassLabel } from "./mass";

export interface BulletinFinding {
  /** Problems should be corrected; notes only deserve a look. */
  level: "problem" | "note";
  where: string;
  message: string;
}

const WEEKDAYS = [
  "Pondelok",
  "Utorok",
  "Streda",
  "Štvrtok",
  "Piatok",
  "Sobota",
  "Nedeľa"
];
const WEEKDAY_STEMS = [
  "pondel",
  "utor",
  "stred",
  "štvrt",
  "piat",
  "sobot",
  "nede"
];
const MONTHS = [
  "januára",
  "februára",
  "marca",
  "apríla",
  "mája",
  "júna",
  "júla",
  "augusta",
  "septembra",
  "októbra",
  "novembra",
  "decembra"
];
const LONG_NOTICE = 600;

const DASHES = /[-–—_]{3,}/;
/** “Petrone-la”: a word division left inside a name. */
const DIVIDED_NAME = /(?<!\p{L})\p{Lu}\p{Ll}+-\p{Ll}+/u;
const DATED_WEEKDAY = new RegExp(
  `(?<!\\p{L})(${WEEKDAY_STEMS.join(
    "|"
  )})\\p{L}*,?\\s+(\\d{1,2})\\.\\s*(${MONTHS.join(
    "|"
  )})(?!\\p{L})(?:\\s+(\\d{4}))?`,
  "giu"
);

function checkText(text: string, add: (message: string) => void) {
  if (DASHES.test(text)) add("Ostali tu pomlčky navyše.");
  const divided = text.match(DIVIDED_NAME);
  if (divided) add(`„${divided[0]}“ vyzerá ako zle rozdelené slovo.`);
}

function checkMass(
  mass: Mass,
  day: ScheduleDay,
  where: string
): BulletinFinding[] {
  const findings: BulletinFinding[] = [];
  const add = (message: string, level: BulletinFinding["level"] = "problem") =>
    findings.push({ level, where, message });

  if (!/^(?:(?:[01]?\d|2[0-3]):[0-5]\d|24:00)$/.test(mass.time.trim()))
    add("Čas omše nie je v tvare 18:00.");
  checkText(
    [mass.label, mass.intention, mass.celebrant].filter(Boolean).join(" · "),
    add
  );
  if (isCancelledMass(mass)) {
    add("Omša nebude. V story bude čas prečiarknutý.", "note");
    return findings;
  }

  const intention = filled(mass.intention);
  const celebrant = filled(mass.celebrant);
  const missing = [!celebrant && "kňaz", !intention && "úmysel"].filter(
    Boolean
  );
  if (missing.length) add(`Chýba ${missing.join(" a ")}.`);

  const others = day.masses.filter(
    (other) =>
      other !== mass && other.time === mass.time && !isCancelledMass(other)
  );
  if (
    celebrant &&
    others.some((other) => filled(other.celebrant) === celebrant)
  )
    add(`${celebrant} má v tomto čase dve omše.`);
  else if (
    others.some((other) => getMassPlace(other) === getMassPlace(mass)) &&
    day.masses.findIndex((other) => other.time === mass.time) ===
      day.masses.indexOf(mass)
  )
    add("Dve omše v rovnakom čase bez uvedeného miesta.", "note");

  return findings;
}

/** “V stredu 11. novembra” must really be a Wednesday. */
function checkDates(text: string, weekStart: CalendarDate): string[] {
  return [...text.matchAll(DATED_WEEKDAY)].flatMap(
    ([written, stem, day, month, year]) => {
      const monthIndex = MONTHS.indexOf(month.toLowerCase());
      const [startYear, startMonth] = weekStart.split("-").map(Number);
      const fullYear = year
        ? Number(year)
        : startYear + (monthIndex + 1 < startMonth - 6 ? 1 : 0);
      const date = new Date(Date.UTC(fullYear, monthIndex, Number(day)));
      if (date.getUTCMonth() !== monthIndex)
        return [`Dátum „${written}“ neexistuje.`];
      const actual = (date.getUTCDay() + 6) % 7;
      return actual === WEEKDAY_STEMS.indexOf(stem.toLowerCase())
        ? []
        : [`„${written}“ nesedí, je to ${WEEKDAYS[actual].toLowerCase()}.`];
    }
  );
}

export function checkBulletin(
  weekStart: CalendarDate,
  days: readonly ScheduleDay[],
  announcements: readonly string[]
): BulletinFinding[] {
  const findings: BulletinFinding[] = [];

  days.forEach((day, index) => {
    const name = `${WEEKDAYS[index % 7]} ${formatDate(day.date)}`;
    const masses = day.masses.filter((mass) => mass.time.trim());
    if (day.status !== "no-masses" && !masses.length)
      findings.push({
        level: "problem",
        where: name,
        message: "Nie je vyplnená žiadna omša."
      });
    if (day.liturgy)
      checkText(day.liturgy, (message) =>
        findings.push({ level: "problem", where: name, message })
      );
    if (day.status === "scheduled")
      for (const mass of masses)
        findings.push(...checkMass(mass, day, `${name} o ${mass.time}`));
    if (day.date !== addDays(weekStart, index))
      findings.push({
        level: "problem",
        where: name,
        message: "Deň nepatrí na toto miesto v týždni."
      });
  });

  const seen = new Set<string>();
  announcements.forEach((notice, index) => {
    const text = notice.trim();
    if (!text) return;
    const where = `Oznam ${index + 1}`;
    const add = (
      message: string,
      level: BulletinFinding["level"] = "problem"
    ) => findings.push({ level, where, message });
    checkText(text, add);
    for (const message of checkDates(text, weekStart)) add(message);
    if (seen.has(text)) add("Rovnaký oznam je tu dvakrát.");
    seen.add(text);
    if (text.length > LONG_NOTICE)
      add(
        `Má ${text.length} znakov. Skráťte ho alebo rozdeľte na viac odrážok.`,
        "note"
      );
  });
  return findings;
}
