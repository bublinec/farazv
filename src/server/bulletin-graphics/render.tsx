import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import {
  GRAPHIC_FORMATS,
  MAX_INTENTION_LINES,
  estimateTextWidth,
  formatGraphicDays,
  formatGraphicWeek,
  getIntentionRowPadding,
  getMassLineHeight,
  getMassTag,
  getMassTileRows,
  getIntentionScale,
  hasIntentionPictures,
  layoutIntention,
  splitNoticeWords,
  type GraphicDay,
  type GraphicFormat,
  type GraphicIntentionDay,
  type GraphicNotice,
  type GraphicSlide,
  type IntentionFormat
} from "@/lib/bulletin-graphics";
import { FEAST_LABELS, type Feast } from "@/lib/feast-days";
import type { CalendarDate } from "@/content/types";
import { keepShortWordsTogether } from "@/lib/typography";
import { PRIVATE_RESPONSE_HEADERS } from "../http";

const NAVY = "#111A2B";
const SLATE = "#34506E";
const GOLD = "#8C6520";
const CREAM = "#F3EDE1";
const HIGHLIGHT = "#FFF3D6";
const LIGHT_GOLD = "#E2BE78";

const LOGO = { width: 406, height: 98 };

/** The width/height ratio follows the supplied file; replace both together. */
let assets: ReturnType<typeof loadAssets> | undefined;

async function loadAssets() {
  const directory = path.join(
    process.cwd(),
    "src/server/bulletin-graphics/assets"
  );
  const [regular, bold, logo] = await Promise.all(
    ["SourceSans3-Regular.ttf", "SourceSans3-Bold.ttf", "parish-logo.png"].map(
      (name) => readFile(path.join(directory, name))
    )
  );
  return {
    regular,
    bold,
    logo: `data:image/png;base64,${logo.toString("base64")}`
  };
}

function getAssets() {
  assets ??= loadAssets().catch((error) => {
    // A transient read failure must not disable pictures until a restart.
    assets = undefined;
    throw error;
  });
  return assets;
}

/** An outline replaces part of the padding, so highlighted days keep their size. */
function daySurface(feast: Feast | undefined, vertical: number, side: number) {
  const outline = feast ? 4 : 0;
  return {
    padding: `${vertical - outline}px ${side - outline}px`,
    border: `${outline}px solid ${GOLD}`,
    background: feast === "obligation" ? HIGHLIGHT : "white"
  };
}

function MassLine({
  mass,
  height,
  dark
}: {
  mass: GraphicDay["masses"][number];
  height: number;
  dark: boolean;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", height }}>
      <span
        style={{
          flexShrink: 0,
          width: 142,
          color: mass.cancelled ? "#8A909B" : dark ? "white" : NAVY,
          fontSize: 50,
          fontWeight: mass.cancelled ? 400 : 700,
          textDecoration: mass.cancelled ? "line-through" : "none"
        }}
      >
        {mass.time}
      </span>
      {mass.label ? (
        <span
          style={{
            maxWidth: dark ? 260 : 218,
            marginLeft: 12,
            color: dark ? LIGHT_GOLD : GOLD,
            fontSize: 30,
            lineHeight: 1.05
          }}
        >
          {mass.cancelled ? mass.label : keepTogether(getMassTag(mass.label))}
        </span>
      ) : null}
    </div>
  );
}

/** “sv.” stays with the name, like one-letter words with the next word. */
function keepTogether(text: string): string {
  return keepShortWordsTogether(text).replace(/(^|\s)(sv\.) /giu, "$1$2\u00a0");
}

/** Neighbouring tiles reserve the same title height, so their times line up. */
function getTitleHeight(row: GraphicDay[]): number {
  return Math.max(
    ...row.map((day) => {
      let lines = day.liturgy ? 1 : 0;
      let used = 0;
      for (const word of keepTogether(day.liturgy ?? "").split(" ")) {
        const width = estimateTextWidth(`${word} `, 29);
        if (used && used + width > (day.weekday === "NE" ? 890 : 405)) {
          lines += 1;
          used = 0;
        }
        used += width;
      }
      return (day.feast ? 38 : 0) + Math.min(3, lines) * 36;
    })
  );
}

function MassTile({
  day,
  line,
  titleHeight
}: {
  day: GraphicDay;
  line: number;
  titleHeight: number;
}) {
  const sunday = day.weekday === "NE";
  const half = Math.ceil(day.masses.length / 2);
  const columns = sunday
    ? [day.masses.slice(0, half), day.masses.slice(half)]
    : [day.masses];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: sunday ? 960 : 469,
        padding: "30px 38px 28px",
        borderRadius: 34,
        background: sunday ? NAVY : day.feast ? HIGHLIGHT : "white"
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontWeight: 700,
          lineHeight: 1.2
        }}
      >
        <span style={{ color: sunday ? "white" : NAVY, fontSize: 44 }}>
          {day.weekdayName}
        </span>
        <span style={{ color: sunday ? LIGHT_GOLD : GOLD, fontSize: 34 }}>
          {day.dateLabel}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          minHeight: titleHeight
        }}
      >
        {day.feast ? (
          <span
            style={{
              color: sunday ? LIGHT_GOLD : GOLD,
              fontSize: 29,
              fontWeight: 700
            }}
          >
            {FEAST_LABELS[day.feast]}
          </span>
        ) : null}
        {day.liturgy ? (
          <div
            style={{
              display: "block",
              lineClamp: 3,
              marginTop: 4,
              color: sunday ? "#D5DBE4" : SLATE,
              fontSize: 29,
              lineHeight: 1.22
            }}
          >
            {keepTogether(day.liturgy)}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", marginTop: 26 }}>
        {day.masses.length ? (
          columns.map((masses, column) => (
            <div
              key={column}
              style={{
                display: "flex",
                flexDirection: "column",
                width: sunday ? 442 : 393
              }}
            >
              {masses.map((mass, index) => (
                <MassLine key={index} mass={mass} height={line} dark={sunday} />
              ))}
            </div>
          ))
        ) : (
          <span style={{ color: sunday ? "white" : SLATE, fontSize: 36 }}>
            {day.note}
          </span>
        )}
      </div>
    </div>
  );
}

function MassTiles({
  days,
  format
}: {
  days: GraphicDay[];
  format: GraphicFormat;
}) {
  const line = getMassLineHeight(days, format);
  return (
    <div style={{ display: "flex", flexDirection: "column", rowGap: 22 }}>
      {getMassTileRows(days).map((row) => (
        <div key={row[0].date} style={{ display: "flex", columnGap: 22 }}>
          {row.map((day) => (
            <MassTile
              key={day.date}
              day={day}
              line={line}
              titleHeight={getTitleHeight(row)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function IntentionDay({
  day,
  format,
  rowPadding
}: {
  day: GraphicIntentionDay;
  format: IntentionFormat;
  rowPadding: number;
}) {
  const px = (value: number) => Math.round(value * getIntentionScale(format));

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        borderRadius: 24,
        ...daySurface(day.feast, px(15), px(30))
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          fontSize: px(35),
          fontWeight: 700
        }}
      >
        <span>{day.weekdayName}</span>
        <span style={{ marginLeft: px(12), color: GOLD }}>{day.dateLabel}</span>
      </div>
      <div
        style={{
          display: "block",
          lineClamp: 1,
          minHeight: px(34),
          marginBottom: px(8),
          color: SLATE,
          fontSize: px(25)
        }}
      >
        {[day.feast ? FEAST_LABELS[day.feast] : "", day.liturgy]
          .filter(Boolean)
          .join(" · ")}
      </div>
      {day.masses.map((mass, index) => (
        <div
          key={index}
          style={{
            display: "flex",
            padding: `${rowPadding}px 0`,
            lineHeight: 1.18
          }}
        >
          <span style={{ width: px(92), fontSize: px(29), fontWeight: 700 }}>
            {mass.time}
          </span>
          <div
            style={{
              display: "block",
              flex: 1,
              lineClamp: MAX_INTENTION_LINES,
              paddingRight: px(16),
              fontSize: px(28)
            }}
          >
            {layoutIntention(mass, format).text}
          </div>
          <span
            style={{
              justifyContent: "flex-end",
              maxWidth: px(190),
              color: SLATE,
              fontSize: px(26),
              textAlign: "right"
            }}
          >
            {mass.celebrant ?? ""}
          </span>
        </div>
      ))}
      {day.note ? (
        <span style={{ color: SLATE, fontSize: px(28) }}>{day.note}</span>
      ) : null}
    </div>
  );
}

function NoticeCard({
  notice,
  fontSize,
  centered
}: {
  notice: GraphicNotice;
  fontSize: number;
  centered: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: centered ? "center" : "flex-start",
        textAlign: centered ? "center" : "left",
        padding: "32px 44px 36px",
        borderRadius: 34,
        background: "white"
      }}
    >
      <span style={{ color: GOLD, fontSize: 36, fontWeight: 700 }}>
        {notice.number}
        {notice.continued ? " · pokračovanie oznamu" : ""}
      </span>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: centered ? "center" : "flex-start",
          columnGap: fontSize * 0.21,
          marginTop: 10,
          fontSize,
          lineHeight: 1.3
        }}
      >
        {splitNoticeWords(notice.text).map((word, index) => (
          <span key={index} style={{ fontWeight: word.strong ? 700 : 400 }}>
            {word.text}
          </span>
        ))}
      </div>
      {notice.continues ? (
        <span
          style={{
            alignSelf: "center",
            marginTop: 18,
            color: NAVY,
            fontSize: 38,
            fontWeight: 700
          }}
        >
          Oznam pokračuje, ťuknite ďalej →
        </span>
      ) : null}
    </div>
  );
}

export async function renderBulletinGraphic(
  slide: GraphicSlide,
  format: GraphicFormat,
  weekStart: CalendarDate
): Promise<Response> {
  const { width, height } = GRAPHIC_FORMATS[format];
  const { regular, bold, logo } = await getAssets();
  const story = format === "story";
  const large = format === "facebook";
  const masses = slide.kind === "masses";
  const intentions = slide.kind === "intentions";

  const image = new ImageResponse(
    (
      <div
        lang="sk"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          height: "100%",
          // Instagram covers the first and last 250 px of a story.
          padding: story
            ? `210px 60px 230px`
            : large
            ? "40px 50px 36px"
            : "50px 60px 40px",
          background: CREAM,
          color: NAVY,
          fontFamily: "Source Sans 3"
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logo}
          alt=""
          width={large ? 336 : LOGO.width}
          height={large ? 81 : LOGO.height}
        />
        <div
          style={{
            marginTop: story ? 26 : large ? 6 : 14,
            fontSize: large ? 72 : intentions ? 80 : story ? 96 : 80,
            fontWeight: 700,
            letterSpacing: "0.02em",
            lineHeight: 1.1
          }}
        >
          {masses || intentions ? "SVÄTÉ OMŠE" : "FARSKÉ OZNAMY"}
        </div>
        <div
          style={{
            marginTop: 4,
            marginBottom: large ? 16 : intentions ? 22 : story ? 36 : 24,
            color: GOLD,
            fontSize: story ? 44 : large ? 42 : 38,
            fontWeight: 700
          }}
        >
          {slide.kind !== "announcements" && slide.days.length < 7
            ? `${formatGraphicWeek(weekStart)} · ${formatGraphicDays(
                slide.days
              )}`
            : formatGraphicWeek(weekStart)}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            ...(story ? { flexGrow: 1, justifyContent: "center" } : {}),
            rowGap: masses ? 0 : intentions ? (story ? 14 : 10) : 20
          }}
        >
          {slide.kind === "masses" ? (
            <MassTiles days={slide.days} format={format} />
          ) : slide.kind === "intentions" && hasIntentionPictures(format) ? (
            slide.days.map((day) => (
              <IntentionDay
                key={day.date}
                day={day}
                format={format}
                rowPadding={getIntentionRowPadding(slide.days, format)}
              />
            ))
          ) : slide.kind === "announcements" ? (
            slide.notices.map((notice) => (
              <NoticeCard
                key={notice.number}
                notice={notice}
                fontSize={slide.fontSize}
                centered={
                  slide.notices.length === 1 && notice.text.length <= 300
                }
              />
            ))
          ) : null}
        </div>
        <div
          style={{
            marginTop: story ? (intentions ? 22 : 34) : "auto",
            fontSize: large ? 38 : 34,
            fontWeight: 700
          }}
        >
          {masses
            ? "Úmysly a viac na farskom webe farazv.sk"
            : intentions
            ? "Celé úmysly a oznamy na farazv.sk"
            : "Viac na farskom webe farazv.sk"}
        </div>
        {slide.part ? (
          <div
            style={{
              marginTop: 6,
              color: SLATE,
              fontSize: large ? 34 : 32,
              fontWeight: 700
            }}
          >
            {slide.part}
          </div>
        ) : null}
      </div>
    ),
    {
      width,
      height,
      fonts: [
        { name: "Source Sans 3", data: regular, weight: 400, style: "normal" },
        { name: "Source Sans 3", data: bold, weight: 700, style: "normal" }
      ]
    }
  );

  // Finish rendering here so a failure becomes a normal error response.
  return new Response(await image.arrayBuffer(), {
    headers: { ...PRIVATE_RESPONSE_HEADERS, "Content-Type": "image/png" }
  });
}
