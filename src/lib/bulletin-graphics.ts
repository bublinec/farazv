import type {
  Bulletin,
  CalendarDate,
  Mass,
  ScheduleDay
} from "@/content/types";
import { addDays, formatDate } from "./calendar";
import { suggestFeast, type Feast, type FeastChoice } from "./feast-days";
import { splitLiturgy } from "./liturgy-day";
import { formatCelebrantName, getMassLabel } from "./mass";
import { keepShortWordsTogether } from "./typography";

/** Pixel sizes of every downloadable picture. */
export const GRAPHIC_FORMATS = {
  story: {
    label: "Story",
    width: 1080,
    height: 1920
  },
  instagram: {
    label: "Príspevok na Instagram",
    width: 1080,
    height: 1440
  },
  facebook: {
    label: "Príspevok na Facebook",
    width: 1080,
    height: 1350
  }
} as const;

export type GraphicFormat = keyof typeof GRAPHIC_FORMATS;

/** Formats offered to editors; posts stay prepared for later. */
export const OFFERED_FORMATS: readonly GraphicFormat[] = ["story"];

export function isGraphicFormat(value: unknown): value is GraphicFormat {
  return typeof value === "string" && Object.hasOwn(GRAPHIC_FORMATS, value);
}

export interface GraphicNotice {
  number: string;
  text: string;
  /** Starts on the previous picture. */
  continued?: boolean;
  /** Ends on the next picture. */
  continues?: boolean;
}

export interface GraphicDay {
  date: CalendarDate;
  weekday: string;
  weekdayName: string;
  dateLabel: string;
  feast?: Feast;
  liturgy?: string;
  masses: { time: string; label?: string; cancelled?: boolean }[];
  note?: string;
}

export interface GraphicIntentionDay extends Omit<GraphicDay, "masses"> {
  masses: {
    time: string;
    label?: string;
    intention?: string;
    celebrant?: string;
  }[];
}

export type GraphicSlide = (
  | { kind: "masses"; days: GraphicDay[] }
  | { kind: "intentions"; days: GraphicIntentionDay[] }
  | { kind: "announcements"; notices: GraphicNotice[]; fontSize: number }
) & {
  /** “01 / 05” when one topic needs more pictures. */
  part?: string;
};

/** Announcements are published only as stories; the website has full texts. */
export function hasAnnouncementPictures(format: GraphicFormat): boolean {
  return format === "story";
}

/** Far above any real notice; it only bounds one request. */
export const MAX_NOTICE_LENGTH = 5000;
export const MAX_NOTICES = 40;

const SUGGESTED_NOTICE_LENGTH = 220;
const MAX_NOTICES_PER_PICTURE = 4;
const NOTICES_HEIGHT = 1000;
/** The line that sends readers to the next picture. */
const CONTINUES_HEIGHT = 68;
/** The real width is 872 px; estimated letter widths are rounded up. */
const NOTICE_LINE_WIDTH = 880;
const NOTICE_LINE_HEIGHT = 1.3;
const CARD_CHROME = 134;
/** Readable text matters more than fewer stories; whole notices always fit. */
const NOTICE_FONT_SIZES = { min: 38, comfortable: 42, shared: 46, alone: 56 };
const CARD_GAP = 20;

/** Notices are Markdown; pictures need the same words without the markup. */
export function plainNotice(markdown: string): string {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<((?:https?:\/\/|mailto:)[^>]+)>/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/(\*\*|__)(?=\S)(.+?)\1/gs, "$2")
    .replace(/(?<![\p{L}\p{N}])([*_])(?=\S)(.+?)\1(?![\p{L}\p{N}])/gsu, "$2")
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Shorter story wording an editor can ask for and change. It ends after a
 * whole sentence when possible, otherwise after a whole word with an ellipsis.
 */
export function shortenNotice(text: string): string {
  if (text.length <= SUGGESTED_NOTICE_LENGTH) return text;
  const start = text.slice(0, SUGGESTED_NOTICE_LENGTH);
  let end = 0;
  let length = 0;
  for (const sentence of splitSentences(text)) {
    length += (length ? 1 : 0) + sentence.length;
    if (length <= SUGGESTED_NOTICE_LENGTH) end = length;
  }
  if (end >= SUGGESTED_NOTICE_LENGTH / 2) return start.slice(0, end);
  return `${start
    .slice(0, start.lastIndexOf(" "))
    .replace(/(?:\s+\p{L})+$/u, "")
    .replace(/[\s,;:–-]+$/u, "")}…`;
}

const ABBREVIATION =
  /^[„"(]?(?:Mons|Mgr|Ing|prof|doc|ThDr|PhDr|JUDr|MUDr|RNDr|napr|resp|tel)\.$/iu;

function splitSentences(text: string): string[] {
  const words = text.split(" ");
  const sentences: string[] = [];
  let start = 0;
  words.forEach((word, index) => {
    const next = words[index + 1];
    if (
      next === undefined ||
      (/\p{L}{3,}[“”"]?[.!?][“”"]?$/u.test(word) &&
        !ABBREVIATION.test(word) &&
        /^[„"]?\p{Lu}/u.test(next))
    ) {
      sentences.push(words.slice(start, index + 1).join(" "));
      start = index + 1;
    }
  });
  return sentences;
}

const DATE_OR_TIME =
  /(?:(?<!\p{L})(?:pondel|utor|stred|štvrt|piat|sobot|nede)\p{L}*\s+)?(?<![\d.])\d{1,2}\.\s+(?:január|február|marc|apríl|máj|jún|júl|august|septemb|októb|novemb|decemb)\p{L}*|(?<![\d.:])(?:[01]?\d|2[0-4])[.:][0-5]\d(?!\d|\.\s*\d)(?:\s*(?:hod\.?|h)(?!\p{L}))?/giu;

/**
 * Words of a notice for drawing: dates and times stand out, and a day stays
 * with its month, a time with “hod.” and “sv.” with the name.
 */
export function splitNoticeWords(
  text: string
): { text: string; strong: boolean }[] {
  const mark = "\u2060";
  return keepShortWordsTogether(
    text
      .replace(DATE_OR_TIME, (match) =>
        match
          .replace(/(\d) (?=h)|(\d\.) /giu, "$1$2\u00a0")
          .split(" ")
          .map((word) => mark + word)
          .join(" ")
      )
      .replace(/(^|\s)(sv\.|Mons\.) /giu, "$1$2\u00a0")
  )
    .split(" ")
    .map((word) => ({
      text: word.replaceAll(mark, ""),
      strong: word.includes(mark)
    }));
}

export function estimateNoticeHeight(text: string, fontSize: number): number {
  const space = estimateTextWidth(" ", fontSize);
  let lines = 1;
  let used = 0;
  for (const { text: word } of splitNoticeWords(text)) {
    const width = estimateTextWidth(word, fontSize);
    if (used && used + space + width > NOTICE_LINE_WIDTH) {
      lines += 1;
      used = 0;
    }
    used += (used ? space : 0) + width;
  }
  return CARD_CHROME + lines * fontSize * NOTICE_LINE_HEIGHT;
}

function fitsAlone(text: string): boolean {
  return estimateNoticeHeight(text, NOTICE_FONT_SIZES.min) <= NOTICES_HEIGHT;
}

/** Only a notice too long for one picture may continue on the next one. */
export function splitNotice(text: string): string[] {
  if (fitsAlone(text)) return [text];
  return splitSentences(text).flatMap((sentence) => {
    const parts: string[] = [];
    let part = "";
    for (const word of sentence.split(" ")) {
      const longer = part ? `${part} ${word}` : word;
      if (part && !fitsAlone(longer)) {
        parts.push(part);
        part = word;
      } else part = longer;
    }
    return [...parts, part];
  });
}

interface NoticePage {
  notices: GraphicNotice[];
  fontSize: number;
}

function fitNotices(notices: GraphicNotice[]): NoticePage | undefined {
  if (notices.length > MAX_NOTICES_PER_PICTURE) return undefined;
  const { min, shared, alone } = NOTICE_FONT_SIZES;
  const height = (fontSize: number) =>
    notices.reduce(
      (total, { text, continues }) =>
        total +
        estimateNoticeHeight(text, fontSize) +
        (continues ? CONTINUES_HEIGHT : 0),
      (notices.length - 1) * CARD_GAP
    );
  let fontSize = notices.length > 1 ? shared : alone;
  while (fontSize >= min && height(fontSize) > NOTICES_HEIGHT) fontSize -= 2;
  return fontSize < min ? undefined : { notices, fontSize };
}

interface NoticeItem extends GraphicNotice {
  /** Position in the bulletin. */
  order: number;
  /** Full pictures that must come right before the end of a long notice. */
  before?: NoticePage[];
}

/** Fills whole pictures and leaves the end to share one with other notices. */
function prepareNotice(text: string, order: number): NoticeItem {
  const parts = splitNotice(text);
  const before: NoticePage[] = [];
  let used: string[] = [];
  for (const part of parts) {
    const longer = [...used, part].join(" ");
    const { comfortable } = NOTICE_FONT_SIZES;
    if (
      used.length &&
      estimateNoticeHeight(longer, comfortable - 4) + CONTINUES_HEIGHT >
        NOTICES_HEIGHT
    ) {
      const page = fitNotices([
        {
          number: "",
          text: used.join(" "),
          continues: true,
          ...(before.length ? { continued: true } : {})
        }
      ]);
      if (page) before.push(page);
      used = [part];
    } else used.push(part);
  }
  return {
    number: "",
    text: used.join(" "),
    order,
    ...(before.length ? { continued: true, before } : {})
  };
}

/** Exact comparison stays fast for this many notices at once. */
const MAX_COMPARED_NOTICES = 12;

/** Finds the best groups regardless of order; nearby notices win a tie. */
function groupNotices(items: readonly NoticeItem[]) {
  type Group = { items: NoticeItem[]; page: NoticePage };
  const groups = new Map<number, { cost: number; group: Group } | null>();
  const evaluate = (mask: number) => {
    const known = groups.get(mask);
    if (known !== undefined) return known;
    const chosen = items
      .filter((_, index) => mask & (1 << index))
      // The end of a long notice directly follows its previous picture.
      .sort((left, right) => Number(!!right.before) - Number(!!left.before));
    const page =
      chosen.filter((item) => item.before).length > 1
        ? undefined
        : fitNotices(chosen);
    let result = null;
    if (page) {
      const small = Math.max(0, NOTICE_FONT_SIZES.comfortable - page.fontSize);
      const orders = chosen.map((item) => item.order);
      result = {
        cost:
          50 +
          small * small +
          (chosen.length === 1 ? 100 : 0) +
          (Math.max(...orders) - Math.min(...orders)) * 2,
        group: { items: chosen, page }
      };
    }
    groups.set(mask, result);
    return result;
  };

  const best: { cost: number; groups: Group[] }[] = [{ cost: 0, groups: [] }];
  const full = (1 << items.length) - 1;
  for (let mask = 1; mask <= full; mask++) {
    const first = mask & -mask;
    const rest = mask ^ first;
    let winner = { cost: Infinity, groups: [] as Group[] };
    const extend = (group: number, available: number, size: number) => {
      const result = evaluate(group);
      if (result) {
        const previous = best[mask ^ group];
        const cost = previous.cost + result.cost;
        if (cost < winner.cost)
          winner = { cost, groups: [...previous.groups, result.group] };
      }
      if (size === MAX_NOTICES_PER_PICTURE) return;
      for (let left = available; left; ) {
        const next = left & -left;
        left ^= next;
        extend(group | next, left, size + 1);
      }
    };
    extend(first, rest, 1);
    best[mask] = winner;
  }
  return best[full].groups;
}

/**
 * Combines notices by length so that at least two share a picture where they
 * fit. Pictures follow the bulletin as closely as possible and notices are
 * numbered in the order in which people see them.
 */
export function paginateNotices(texts: readonly string[]): NoticePage[] {
  const items = texts
    .map((text) => text.trim())
    .filter(Boolean)
    .map(prepareNotice);

  const pages: NoticePage[] = [];
  for (let start = 0; start < items.length; start += MAX_COMPARED_NOTICES)
    groupNotices(items.slice(start, start + MAX_COMPARED_NOTICES))
      .map((group) => ({
        ...group,
        order: Math.min(...group.items.map((item) => item.order))
      }))
      .sort((left, right) => left.order - right.order)
      .forEach(({ items: [first], page }) =>
        pages.push(...(first.before ?? []), page)
      );

  let number = 0;
  return pages.map(({ notices, fontSize }) => ({
    fontSize,
    notices: notices.map(({ text, continued, continues }) => {
      if (!continued) number += 1;
      return {
        number: String(number).padStart(2, "0"),
        text,
        ...(continued ? { continued } : {}),
        ...(continues ? { continues } : {})
      };
    })
  }));
}

const WEEKDAY_NAMES = [
  "Pondelok",
  "Utorok",
  "Streda",
  "Štvrtok",
  "Piatok",
  "Sobota",
  "Nedeľa"
];
const WEEKDAYS = ["PO", "UT", "ST", "ŠT", "PI", "SO", "NE"];

/** “Rekolekcie – sv. omša nebude”: people must not come at that time. */
export function isCancelledMass(mass: Pick<Mass, "intention" | "label">) {
  return /(?<!\p{L})(?:nebude|nebudú|zrušená|zrušené|odpadá)(?!\p{L})/iu.test(
    `${mass.label ?? ""} ${mass.intention ?? ""}`
  );
}

/** “Sv. omša v Charite sv. Alžbety” names a place, not an intention. */
export function getMassPlace(mass: Mass): string {
  const written = filled(mass.intention).match(
    /^(?:sv\.|svätá)\s+omša\s+((?:vo?|na)\s+\S.{0,34})$/iu
  );
  return getMassLabel(mass) || (written?.[1] ?? "");
}

function graphicMass(mass: Mass) {
  const label = getMassLabel(mass);
  return {
    time: mass.time.replace(/^0(?=\d:)/, ""),
    ...(label ? { label } : {})
  };
}

/** The weekly overview shows times only. */
function graphicDay(
  day: ScheduleDay,
  index: number,
  choice?: FeastChoice
): GraphicDay {
  const feast = choice ?? suggestFeast(day);
  const { liturgy } = splitLiturgy(day.liturgy, day.liturgyType);
  const scheduled =
    day.status === "scheduled"
      ? day.masses.filter((mass) => mass.time.trim())
      : [];
  const masses = scheduled.map((mass) => {
    const { time } = graphicMass(mass);
    if (isCancelledMass(mass))
      return { time, label: "nebude", cancelled: true };
    const label = getMassPlace(mass);
    return { time, ...(label ? { label } : {}) };
  });

  return {
    date: day.date,
    weekday: WEEKDAYS[index],
    weekdayName: WEEKDAY_NAMES[index],
    dateLabel: formatDate(day.date),
    ...(feast ? { feast } : {}),
    ...(liturgy ? { liturgy } : {}),
    masses,
    ...(day.status === "no-masses"
      ? { note: "Bez svätej omše" }
      : masses.length
      ? {}
      : { note: "Rozpis nie je doplnený" })
  };
}

const INTENTION_CARD_GAP = 14;

/** Space for the days, and text size relative to the story. */
const INTENTION_LAYOUTS = {
  story: { height: 1060, scale: 1.2 },
  facebook: { height: 945, scale: 1.3 }
} as const;

export type IntentionFormat = keyof typeof INTENTION_LAYOUTS;

export function hasIntentionPictures(
  format: GraphicFormat
): format is IntentionFormat {
  return Object.hasOwn(INTENTION_LAYOUTS, format);
}

export function getIntentionScale(format: GraphicFormat): number {
  return hasIntentionPictures(format) ? INTENTION_LAYOUTS[format].scale : 1;
}

/** Source Sans 3 Regular widths per unit of font size, rounded up. */
const CHARACTER_WIDTHS: readonly [string, number][] = [
  [" \u00a0", 0.2],
  ["iíj.,;:·lĺľIÍ", 0.27],
  ["f()tťrŕ/-", 0.35],
  ["sšzžcčvyýx„“", 0.47],
  ["mwMW", 0.83],
  ["HNUÚOÓDĎGKB", 0.66]
];

export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const character of text)
    width +=
      CHARACTER_WIDTHS.find(([group]) => group.includes(character))?.[1] ??
      0.56;
  return width * fontSize;
}

/** Editors mark a missing celebrant or intention with dashes. */
export function filled(value?: string): string {
  const text = (value ?? "")
    .replace(/[-–—]{3,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(text) ? text : "";
}

function intentionDay(
  day: ScheduleDay,
  index: number,
  choice?: FeastChoice
): GraphicIntentionDay {
  const overview = graphicDay(day, index, choice);
  if (day.status !== "scheduled") return overview;
  return {
    ...overview,
    masses: day.masses
      .filter((mass) => mass.time.trim())
      .map((mass) => {
        const intention = filled(mass.intention);
        const celebrant = formatCelebrantName(filled(mass.celebrant));
        return {
          ...graphicMass(mass),
          ...(intention ? { intention } : {}),
          ...(celebrant ? { celebrant } : {})
        };
      })
  };
}

export const MAX_INTENTION_LINES = 3;

/**
 * Words of one Mass, wrapped to at most three lines. One-letter words and the
 * “+” for the deceased stay with the next word, also before an ellipsis.
 */
export function layoutIntention(
  mass: GraphicIntentionDay["masses"][number],
  format: IntentionFormat
): {
  text: string;
  lines: number;
} {
  const { scale } = INTENTION_LAYOUTS[format];
  // Card padding, the time and the gap before the celebrant take 175 px.
  const room =
    960 - scale * (175 + estimateTextWidth(mass.celebrant ?? "", 26));
  const fontSize = 28 * scale;
  const words = keepShortWordsTogether(
    [mass.label, mass.intention].filter(Boolean).join(" · ")
  )
    .replace(/\+ +/g, "+\u00a0")
    .split(" ");

  let lines = 1;
  let used = 0;
  for (const [index, word] of words.entries()) {
    const width = estimateTextWidth(word, fontSize);
    const next = used ? used + fontSize * 0.2 + width : width;
    if (used && next > room) {
      lines += 1;
      used = width;
    } else used = next;

    if (lines > MAX_INTENTION_LINES)
      return {
        text: `${words
          .slice(0, index)
          .join(" ")
          .replace(/[\s,;·+–-]+$/u, "")}…`,
        lines: MAX_INTENTION_LINES
      };
  }
  return { text: words.join(" "), lines };
}

/** Every day reserves a title line, so completing a title cannot move days. */
export function estimateIntentionDayHeight(
  day: GraphicIntentionDay,
  format: IntentionFormat
): number {
  const rows = day.masses.reduce(
    (height, mass) => height + 10 + layoutIntention(mass, format).lines * 33,
    0
  );
  return (118 + (rows || 40)) * INTENTION_LAYOUTS[format].scale;
}

/** Uses the fewest pictures, then makes them as evenly filled as possible. */
function splitEvenly<Item>(
  items: readonly Item[],
  heights: readonly number[],
  full: number
): Item[][] {
  const split = (limit: number) => {
    const pages: Item[][] = [];
    let used = Infinity;
    items.forEach((item, index) => {
      if (used + heights[index] > limit) {
        pages.push([]);
        used = 0;
      }
      pages[pages.length - 1].push(item);
      used += heights[index];
    });
    return pages;
  };

  const count = split(full).length;
  let limit = Math.min(full, Math.max(...heights));
  while (split(limit).length > count) limit += 10;
  return split(limit);
}

export function paginateIntentionDays(
  days: readonly GraphicIntentionDay[],
  format: IntentionFormat
): GraphicIntentionDay[][] {
  return splitEvenly(
    days,
    days.map(
      (day) => estimateIntentionDayHeight(day, format) + INTENTION_CARD_GAP
    ),
    INTENTION_LAYOUTS[format].height + INTENTION_CARD_GAP
  );
}

/** Free space goes between the lines, up to a comfortable spacing. */
export function getIntentionRowPadding(
  days: readonly GraphicIntentionDay[],
  format: IntentionFormat
): number {
  const used = days.reduce(
    (height, day) =>
      height + estimateIntentionDayHeight(day, format) + INTENTION_CARD_GAP,
    -INTENTION_CARD_GAP
  );
  const rows = days.reduce(
    (count, day) => count + Math.max(1, day.masses.length),
    0
  );
  const extra = Math.floor(
    (INTENTION_LAYOUTS[format].height - used) / (2 * rows)
  );
  return 4 + Math.min(12, Math.max(0, extra));
}

/** Intentions and celebrants stay on the website at the owner's request. */
const SHOW_INTENTIONS = false;

export function buildGraphicSlides(
  bulletin: Pick<Bulletin, "days">,
  notices: readonly string[],
  format: GraphicFormat,
  /** One choice per day; without it the calendar decides. */
  feasts?: readonly FeastChoice[],
  showIntentions: boolean = SHOW_INTENTIONS
): GraphicSlide[] {
  const slides: GraphicSlide[] = [];
  if (bulletin.days.some((day) => day.status !== "unpublished"))
    for (const days of paginateMassDays(
      bulletin.days.map((day, index) =>
        graphicDay(day, index, feasts?.[index])
      ),
      format
    ))
      slides.push({ kind: "masses", days });

  if (
    showIntentions &&
    hasIntentionPictures(format) &&
    bulletin.days.some((day) =>
      day.masses.some((mass) => filled(mass.intention))
    )
  )
    for (const days of paginateIntentionDays(
      bulletin.days.map((day, index) =>
        intentionDay(day, index, feasts?.[index])
      ),
      format
    ))
      slides.push({ kind: "intentions", days });

  if (hasAnnouncementPictures(format))
    for (const page of paginateNotices(notices))
      slides.push({ kind: "announcements", ...page });

  // Topics are numbered separately, so leaving one out keeps the rest right.
  return slides.map((slide) => {
    const topic = slides.filter(({ kind }) => kind === slide.kind);
    if (topic.length < 2) return slide;
    const [part, total] = [topic.indexOf(slide) + 1, topic.length].map(
      (value) => String(value).padStart(2, "0")
    );
    return { ...slide, part: `${part} / ${total}` };
  });
}

/** Tags read on their own, so short notes become full words. */
const TAG_NAMES = new Map([
  ["deti", "Detská"],
  ["mládež", "Mládežnícka"],
  ["rodiny", "Rodinná"]
]);

const MASS_TILES_HEIGHT = { story: 1030, instagram: 940, facebook: 860 };
const MASS_TILE_GAP = 22;
/** Height of one Mass inside a tile, from tight to airy. */
const MASS_LINE = { min: 54, max: 76 };

/** Two weekdays share a row of tiles; Sunday is a wide tile of its own. */
export function getMassTileRows(days: readonly GraphicDay[]): GraphicDay[][] {
  const rows: GraphicDay[][] = [];
  for (const day of days) {
    const last = rows[rows.length - 1];
    if (last?.length === 1 && day.weekday !== "NE" && last[0].weekday !== "NE")
      last.push(day);
    else rows.push([day]);
  }
  return rows;
}

/** Titles always reserve three lines, so completing one cannot move days. */
function tileRowHeight(row: readonly GraphicDay[], line: number): number {
  return (
    Math.max(
      ...row.map((day) => {
        const sunday = day.weekday === "NE";
        const lines = Math.max(1, day.masses.length);
        return (
          (sunday ? 174 : 244) +
          (day.feast && !sunday ? 38 : 0) +
          (sunday ? Math.ceil(lines / 2) : lines) * line
        );
      })
    ) + MASS_TILE_GAP
  );
}

/** Two pictures hold an ordinary week; a third one is only for extreme weeks. */
export function paginateMassDays(
  days: readonly GraphicDay[],
  format: GraphicFormat
): GraphicDay[][] {
  const rows = getMassTileRows(days);
  return splitEvenly(
    rows,
    rows.map((row) => tileRowHeight(row, MASS_LINE.min)),
    MASS_TILES_HEIGHT[format] + MASS_TILE_GAP
  ).map((page) => page.flat());
}

/** The most generous spacing that still fits the picture. */
export function getMassLineHeight(
  days: readonly GraphicDay[],
  format: GraphicFormat
): number {
  const rows = getMassTileRows(days);
  let line = MASS_LINE.max;
  const height = () =>
    rows.reduce((total, row) => total + tileRowHeight(row, line), 0);
  while (
    line > MASS_LINE.min &&
    height() > MASS_TILES_HEIGHT[format] + MASS_TILE_GAP
  )
    line -= 2;
  return line;
}

export function getMassTag(label: string): string {
  return (
    TAG_NAMES.get(label.trim().toLocaleLowerCase("sk")) ??
    label.charAt(0).toLocaleUpperCase("sk") + label.slice(1)
  );
}

/** “21. – 27. decembra”, or “28. decembra – 3. januára” across months. */
export function formatGraphicWeek(weekStart: CalendarDate): string {
  const end = addDays(weekStart, 6);
  const sameMonth = weekStart.slice(0, 7) === end.slice(0, 7);
  const long = (date: CalendarDate) => formatDate(date, { month: "long" });
  return sameMonth
    ? `${Number(weekStart.slice(8))}. – ${long(end)}`
    : `${long(weekStart)} – ${long(end)}`;
}

/** “PO – ŠT”, or one weekday when a story holds a single day. */
export function formatGraphicDays(
  days: readonly Pick<GraphicDay, "weekday">[]
): string {
  return [...new Set([days[0].weekday, days[days.length - 1].weekday])].join(
    " – "
  );
}

export function graphicFilename(
  weekStart: CalendarDate,
  format: GraphicFormat,
  slides: readonly GraphicSlide[],
  index: number
): string {
  const { kind } = slides[index];
  const page = slides
    .slice(0, index + 1)
    .filter((slide) => slide.kind === kind).length;
  if (kind === "masses") return `omse-${weekStart}-${format}-${page}.png`;
  if (kind === "intentions") return `umysly-${weekStart}-${format}-${page}.png`;
  return `oznamy-${weekStart}-${format}-${page}.png`;
}
