"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { CalendarDate, ScheduleDay } from "@/content/types";
import { Icon } from "@/components/ui/Icon";
import {
  GRAPHIC_FORMATS,
  OFFERED_FORMATS,
  buildGraphicSlides,
  formatGraphicDays,
  formatGraphicWeek,
  graphicFilename,
  hasAnnouncementPictures,
  type GraphicFormat,
  type GraphicSlide
} from "@/lib/bulletin-graphics";
import { checkBulletin, type BulletinFinding } from "@/lib/bulletin-check";
import { suggestFeast, type FeastChoice } from "@/lib/feast-days";
import { GraphicFeasts } from "./GraphicFeasts";
import {
  GraphicNotices,
  isNoticeTooLong,
  type NoticeDraft
} from "./GraphicNotices";
import { GraphicViewer } from "./GraphicViewer";
import { useGraphicPictures } from "./hooks/useGraphicPictures";
import styles from "./Admin.module.css";
import graphics from "./BulletinGraphics.module.css";

/** Typing pauses this long before the pictures follow. */
const REDRAW_DELAY = 700;

const GROUPS: { kind: GraphicSlide["kind"]; label: string }[] = [
  { kind: "masses", label: "Sväté omše" },
  { kind: "intentions", label: "Úmysly" },
  { kind: "announcements", label: "Oznamy" }
];

function slideLabel(slide: GraphicSlide): string {
  if (slide.kind === "masses")
    return `Sväté omše ${formatGraphicDays(slide.days)}`;
  if (slide.kind === "intentions")
    return `Úmysly ${formatGraphicDays(slide.days)}`;

  const numbers = [
    slide.notices[0].number,
    slide.notices[slide.notices.length - 1].number
  ];
  const continued =
    slide.notices.length === 1 && slide.notices[0].continued
      ? " · pokračovanie"
      : "";
  return `Oznamy ${[...new Set(numbers)].join(" – ")}${continued}`;
}

function pictureCount(count: number): string {
  if (count === 1) return "1 obrázok";
  return `${count} ${count > 1 && count < 5 ? "obrázky" : "obrázkov"}`;
}

function drawnTexts(notices: readonly NoticeDraft[]): string[] {
  // Empty texts keep the positions; the pictures leave them out.
  return notices.map(({ included, text }) => (included ? text : ""));
}

/** Changes here shape only the pictures; the saved bulletin is never changed. */
export function BulletinGraphics({
  id,
  weekStart,
  days,
  announcements
}: {
  id: string;
  weekStart: CalendarDate;
  days: ScheduleDay[];
  announcements: string[];
}) {
  const [format, setFormat] = useState<GraphicFormat>("story");
  const [feasts, setFeasts] = useState<FeastChoice[]>(() =>
    days.map(suggestFeast)
  );
  const [notices, setNotices] = useState<NoticeDraft[]>(() =>
    announcements.map((text) => ({ text, included: true }))
  );
  const [texts, setTexts] = useState(() => drawnTexts(notices));
  const [viewed, setViewed] = useState<number | null>(null);
  const announced = hasAnnouncementPictures(format);
  const findings = useMemo(
    () => checkBulletin(weekStart, days, announcements),
    [announcements, days, weekStart]
  );

  useEffect(() => {
    if (notices.some(isNoticeTooLong)) return;
    const next = drawnTexts(notices);
    if (next.every((text, index) => text === texts[index])) return;

    const timer = setTimeout(() => setTexts(next), REDRAW_DELAY);
    return () => clearTimeout(timer);
  }, [notices, texts]);

  const slides = useMemo(
    () => buildGraphicSlides({ days }, texts, format, feasts),
    [days, feasts, format, texts]
  );
  const { pictures, error, retry } = useGraphicPictures({
    id,
    format,
    slides,
    announcements: texts,
    feasts
  });
  const items = slides.map((slide, index) => ({
    kind: slide.kind,
    label: slideLabel(slide),
    filename: graphicFilename(weekStart, format, slides, index),
    url: pictures[index]?.url,
    blob: pictures[index]?.blob
  }));
  const ready = items.filter((item) => item.url).length;
  const complete = items.length > 0 && ready === items.length;
  const { width, height } = GRAPHIC_FORMATS[format];

  return (
    <div>
      <header className={graphics.header}>
        <div>
          <Link
            href={`/admin/records/${encodeURIComponent(id)}`}
            className={styles.hint}
          >
            ← Späť na oznamy
          </Link>
          <h1>Grafika na siete</h1>
          <p>
            {formatGraphicWeek(weekStart)} · {pictureCount(items.length)}
          </p>
        </div>
        <SavePictures items={items} complete={complete} />
      </header>

      <GraphicCheck findings={findings} editorHref={`/admin/records/${id}`} />

      {OFFERED_FORMATS.length > 1 ? (
        <fieldset className={graphics.formats}>
          <legend>Formát</legend>
          {OFFERED_FORMATS.map((name) => (
            <label key={name}>
              <input
                type="radio"
                name="format"
                checked={format === name}
                onChange={() => setFormat(name)}
              />
              {GRAPHIC_FORMATS[name].label} ({GRAPHIC_FORMATS[name].width} ×{" "}
              {GRAPHIC_FORMATS[name].height})
            </label>
          ))}
        </fieldset>
      ) : null}

      <div className={graphics.workspace}>
        <div aria-busy={!complete && !error}>
          <p className="srOnly" role="status">
            {complete
              ? `Hotovo, ${pictureCount(items.length)}.`
              : error
              ? ""
              : "Kreslím obrázky…"}
          </p>
          {error ? (
            <div className={styles.error} role="alert">
              <p>{error}</p>
              <button
                type="button"
                className={styles.secondary}
                onClick={retry}
              >
                Skúsiť znova
              </button>
            </div>
          ) : null}
          {items.length ? null : (
            <p className={styles.empty}>
              Nie je z čoho kresliť. Doplňte rozpis omší alebo oznamy.
            </p>
          )}
          {GROUPS.map((group) => {
            const count = items.filter(({ kind }) => kind === group.kind);
            if (!count.length) return null;

            return (
              <section key={group.kind} aria-labelledby={`group-${group.kind}`}>
                <h2
                  id={`group-${group.kind}`}
                  className={graphics.groupHeading}
                >
                  {group.label}
                  <span>{pictureCount(count.length)}</span>
                </h2>
                <ul className={graphics.pictures}>
                  {items.map((item, index) =>
                    item.kind === group.kind ? (
                      <li key={item.filename}>
                        <button
                          type="button"
                          className={graphics.preview}
                          style={{ aspectRatio: `${width} / ${height}` }}
                          disabled={!item.url}
                          aria-label={`Zväčšiť: ${item.label}`}
                          onClick={() => setViewed(index)}
                        >
                          {item.url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.url}
                              alt={`Náhľad: ${item.label}`}
                              width={width}
                              height={height}
                            />
                          ) : (
                            <span>{error ? "Nenakreslené" : "Kreslím…"}</span>
                          )}
                        </button>
                        <div className={graphics.caption}>
                          <span>{item.label}</span>
                          {item.url ? (
                            <a
                              href={item.url}
                              download={item.filename}
                              aria-label={`Stiahnuť: ${item.label}`}
                              title="Stiahnuť tento obrázok"
                            >
                              <Icon name="download" />
                            </a>
                          ) : null}
                        </div>
                      </li>
                    ) : null
                  )}
                </ul>
              </section>
            );
          })}
        </div>

        <aside className={graphics.adjust} aria-labelledby="graphic-adjust">
          <h2 id="graphic-adjust">Úpravy</h2>
          <p className={styles.hint}>
            Platia iba pre obrázky, web sa nezmení. Obrázky sa prekreslia samy.
          </p>
          {announced && notices.length ? (
            <GraphicNotices
              notices={notices}
              originals={announcements}
              onChange={setNotices}
            />
          ) : null}
          <GraphicFeasts days={days} feasts={feasts} onChange={setFeasts} />
        </aside>
      </div>

      {viewed !== null && items[viewed] ? (
        <GraphicViewer
          pictures={items}
          index={viewed}
          onMove={setViewed}
          onClose={() => setViewed(null)}
        />
      ) : null}
    </div>
  );
}

/** Phones hand the pictures to the gallery or Instagram; computers save files. */
function SavePictures({
  items,
  complete
}: {
  items: readonly { filename: string; url?: string; blob?: Blob }[];
  complete: boolean;
}) {
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const sample = new File([""], "story.png", { type: "image/png" });
    setCanShare(
      window.matchMedia("(pointer: coarse)").matches &&
        !!navigator.canShare?.({ files: [sample] })
    );
  }, []);

  async function downloadAll() {
    for (const { url, filename } of items) {
      if (!url) continue;
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      // Browsers drop downloads that start in the same moment.
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  async function shareAll() {
    const files = items.flatMap(({ blob, filename }) =>
      blob ? [new File([blob], filename, { type: "image/png" })] : []
    );
    try {
      await navigator.share({ files });
    } catch (cause) {
      // Closing the share sheet is a choice, not a failure.
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      await downloadAll();
    }
  }

  return (
    <div className={graphics.save}>
      <button
        type="button"
        className={styles.button}
        disabled={!complete}
        onClick={() => void downloadAll()}
      >
        <Icon name="download" size={18} />
        {complete ? `Stiahnuť všetky (${items.length})` : "Pripravujem…"}
      </button>
      {canShare ? (
        <button
          type="button"
          className={styles.secondary}
          disabled={!complete}
          onClick={() => void shareAll()}
        >
          Zdieľať
        </button>
      ) : null}
    </div>
  );
}

function GraphicCheck({
  findings,
  editorHref
}: {
  findings: readonly BulletinFinding[];
  editorHref: string;
}) {
  const problems = findings.filter(({ level }) => level === "problem");
  if (!findings.length)
    return (
      <p className={graphics.check} data-level="ok">
        <Icon name="check" size={18} /> Skontrolované, všetko je vyplnené.
      </p>
    );

  const notes = findings.length - problems.length;
  const summary = [
    problems.length ? `Treba opraviť: ${problems.length}` : "",
    notes ? `Pozrite si: ${notes}` : ""
  ].filter(Boolean);

  return (
    <details
      className={graphics.check}
      data-level={problems.length ? "problem" : "note"}
    >
      <summary>
        <strong>Kontrola oznamov</strong> {summary.join(" · ")}
        <Icon name="chevron" size={18} />
      </summary>
      <ul>
        {[...problems, ...findings.filter(({ level }) => level === "note")].map(
          ({ where, message }, index) => (
            <li key={index}>
              <strong>{where}</strong> – {message}
            </li>
          )
        )}
      </ul>
      <p>
        <Link href={editorHref}>Opraviť v oznamoch</Link>. Oprava sa prejaví aj
        na webe. Obrázky sa dajú stiahnuť aj bez nej.
      </p>
    </details>
  );
}
