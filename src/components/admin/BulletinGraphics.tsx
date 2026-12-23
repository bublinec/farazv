"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { CalendarDate, ScheduleDay } from "@/content/types";
import {
  GRAPHIC_FORMATS,
  OFFERED_FORMATS,
  MAX_NOTICE_LENGTH,
  buildGraphicSlides,
  formatGraphicDays,
  formatGraphicWeek,
  graphicFilename,
  hasAnnouncementPictures,
  shortenNotice,
  type GraphicFormat
} from "@/lib/bulletin-graphics";
import { checkBulletin } from "@/lib/bulletin-check";
import { formatDate } from "@/lib/calendar";
import {
  FEAST_LABELS,
  suggestFeast,
  type Feast,
  type FeastChoice
} from "@/lib/feast-days";
import { readAdminJson } from "./admin-api";
import styles from "./Admin.module.css";
import graphics from "./BulletinGraphics.module.css";

interface Picture {
  url: string;
  filename: string;
  label: string;
}

/** Shortened wording lives only here; the saved bulletin is never changed. */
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
  const [texts, setTexts] = useState(() => announcements.map(shortenNotice));
  const [drawnTexts, setDrawnTexts] = useState(texts);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const announced = hasAnnouncementPictures(format);
  const findings = checkBulletin(weekStart, days, announcements);
  const tooLong = texts.some((text) => text.trim().length > MAX_NOTICE_LENGTH);
  const blocked =
    announced &&
    drawnTexts.some((text) => text.trim().length > MAX_NOTICE_LENGTH);
  const changed = announced && texts !== drawnTexts;

  useEffect(() => {
    if (blocked) return;
    const controller = new AbortController();
    const urls: string[] = [];
    setPictures([]);
    setError("");
    setLoading(true);

    async function draw() {
      const slides = buildGraphicSlides({ days }, drawnTexts, format, feasts);
      // One at a time keeps the shared server responsive.
      for (const [index, slide] of slides.entries()) {
        const response = await fetch("/api/admin/bulletins/graphics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            format,
            announcements: announced ? drawnTexts : [],
            feasts,
            index
          }),
          signal: controller.signal
        });
        if (!response.ok) {
          await readAdminJson(response, "Obrázok sa nepodarilo vytvoriť.");
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setPictures((current) => [
          ...current,
          {
            url,
            filename: graphicFilename(weekStart, format, slides, index),
            label:
              slide.kind === "masses"
                ? `Sväté omše ${formatGraphicDays(slide.days)}`
                : slide.kind === "intentions"
                ? `Úmysly ${formatGraphicDays(slide.days)}`
                : `Oznamy ${[
                    ...new Set([
                      slide.notices[0].number,
                      slide.notices[slide.notices.length - 1].number
                    ])
                  ].join(" – ")}`
          }
        ]);
      }
    }

    draw()
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Obrázky sa nepodarilo vytvoriť."
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [announced, blocked, days, drawnTexts, feasts, format, id, weekStart]);

  return (
    <div className={styles.dashboard}>
      <div className={styles.heading}>
        <h1>Grafika na siete</h1>
        <Link
          href={`/admin/records/${encodeURIComponent(id)}`}
          className={styles.quietLink}
        >
          Späť na oznamy
        </Link>
      </div>
      <p>
        Týždeň {formatGraphicWeek(weekStart)}. Obrázky vychádzajú z uložených
        oznamov, aj keď ešte nie sú zverejnené.
      </p>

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

      <section aria-labelledby="graphic-check">
        <h2 id="graphic-check">Kontrola pred stiahnutím</h2>
        {findings.length ? (
          <>
            {(["problem", "note"] as const).map((level) => {
              const list = findings.filter((entry) => entry.level === level);
              return list.length ? (
                <div
                  key={level}
                  className={graphics.findings}
                  data-level={level}
                >
                  <h3>
                    {level === "problem" ? "Treba opraviť" : "Pozrite si"} (
                    {list.length})
                  </h3>
                  <ul>
                    {list.map((entry, index) => (
                      <li key={index}>
                        <strong>{entry.where}</strong> – {entry.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
            <p className={styles.hint}>
              Chyby opravte v oznamoch, zmenia sa aj na webe. Obrázky sa dajú
              stiahnuť aj bez opravy.
            </p>
          </>
        ) : (
          <p>Všetko je vyplnené.</p>
        )}
      </section>

      <section aria-labelledby="graphic-feasts">
        <h2 id="graphic-feasts">Sviatky v týždni</h2>
        <p className={styles.hint}>
          Prikázané sviatky a slávnosti sa označia samy. Tu ich môžete zmeniť,
          na webe sa nič nezmení.
        </p>
        <div className={graphics.feasts}>
          {days.map((day, index) => (
            <div className={styles.field} key={day.date}>
              <label htmlFor={`feast-${index}`}>
                {formatDate(day.date, { weekday: "long" })}
              </label>
              <select
                id={`feast-${index}`}
                value={feasts[index]}
                onChange={(event) =>
                  setFeasts(
                    feasts.map((feast, position) =>
                      position === index
                        ? (event.target.value as FeastChoice)
                        : feast
                    )
                  )
                }
              >
                <option value="">Bežný deň</option>
                {(Object.keys(FEAST_LABELS) as Feast[]).map((feast) => (
                  <option key={feast} value={feast}>
                    {FEAST_LABELS[feast]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>

      {announced ? (
        <section aria-labelledby="graphic-texts">
          <h2 id="graphic-texts">Texty oznamov</h2>
          <p className={styles.hint}>
            Dlhé oznamy sú tu skrátené, celé ostávajú na webe. Text môžete
            upraviť. Prázdny oznam sa vynechá. Oznamy sa na story poskladajú
            podľa dĺžky.
          </p>
          <div className={graphics.texts}>
            {texts.map((text, index) => {
              const length = text.trim().length;
              const invalid = length > MAX_NOTICE_LENGTH;
              return (
                <div className={styles.field} key={index}>
                  <label htmlFor={`notice-${index}`}>Oznam {index + 1}</label>
                  <textarea
                    id={`notice-${index}`}
                    rows={3}
                    value={text}
                    aria-invalid={invalid}
                    aria-describedby={`notice-${index}-length`}
                    onChange={(event) =>
                      setTexts(
                        texts.map((current, position) =>
                          position === index ? event.target.value : current
                        )
                      )
                    }
                  />
                  <small
                    id={`notice-${index}-length`}
                    className={invalid ? graphics.tooLong : undefined}
                  >
                    {length} znakov
                    {invalid ? " · skráťte text" : ""}
                  </small>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className={styles.button}
            disabled={tooLong || !changed || loading}
            onClick={() => setDrawnTexts(texts)}
          >
            Prekresliť obrázky
          </button>{" "}
          <button
            type="button"
            className={styles.secondary}
            disabled={
              loading || texts.every((text) => shortenNotice(text) === text)
            }
            onClick={() => {
              const short = texts.map(shortenNotice);
              setTexts(short);
              setDrawnTexts(short);
            }}
          >
            Skrátiť dlhé oznamy
          </button>{" "}
          <button
            type="button"
            className={styles.secondary}
            disabled={loading || (texts === announcements && !changed)}
            onClick={() => {
              setTexts(announcements);
              setDrawnTexts(announcements);
            }}
          >
            Vrátiť celé texty
          </button>
        </section>
      ) : (
        <p className={styles.hint}>Oznamy sa robia len ako story.</p>
      )}

      <section aria-labelledby="graphic-pictures" aria-busy={loading}>
        <h2 id="graphic-pictures">Obrázky</h2>
        <p role="status">
          {blocked && !changed
            ? "Najprv skráťte označené oznamy."
            : loading
            ? "Kreslím obrázky…"
            : changed
            ? "Texty sa zmenili. Prekreslite obrázky."
            : ""}
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <ul className={graphics.pictures}>
          {pictures.map((picture) => (
            <li key={picture.url}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={picture.url}
                alt={`Náhľad: ${picture.label}`}
                width={GRAPHIC_FORMATS[format].width}
                height={GRAPHIC_FORMATS[format].height}
              />
              <a
                href={picture.url}
                download={picture.filename}
                className={styles.secondary}
              >
                Stiahnuť · {picture.label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
