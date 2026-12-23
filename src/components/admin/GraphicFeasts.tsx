import type { ScheduleDay } from "@/content/types";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/calendar";
import { FEAST_LABELS, type Feast, type FeastChoice } from "@/lib/feast-days";
import styles from "./Admin.module.css";
import graphics from "./BulletinGraphics.module.css";

/** Feasts are recognised by themselves, so the choices stay out of the way. */
export function GraphicFeasts({
  days,
  feasts,
  onChange
}: {
  days: readonly ScheduleDay[];
  feasts: readonly FeastChoice[];
  onChange: (feasts: FeastChoice[]) => void;
}) {
  const marked = days
    .filter((_, index) => feasts[index])
    .map((day) => formatDate(day.date));

  return (
    <details className={graphics.feasts}>
      <summary>
        <span>
          <strong>Sviatky v týždni</strong>
          <small>
            {marked.length ? `Zvýraznené: ${marked.join(", ")}` : "Žiadne"}
          </small>
        </span>
        <Icon name="chevron" size={18} />
      </summary>
      {days.map((day, index) => (
        <div className={styles.field} key={day.date}>
          <label htmlFor={`feast-${index}`}>
            {formatDate(day.date, { weekday: "long" })}
          </label>
          <select
            id={`feast-${index}`}
            value={feasts[index]}
            onChange={(event) =>
              onChange(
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
    </details>
  );
}
