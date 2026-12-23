"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { MAX_NOTICE_LENGTH, shortenNotice } from "@/lib/bulletin-graphics";
import styles from "./Admin.module.css";
import graphics from "./BulletinGraphics.module.css";

export interface NoticeDraft {
  text: string;
  included: boolean;
}

export function isNoticeTooLong({ text, included }: NoticeDraft): boolean {
  return included && text.trim().length > MAX_NOTICE_LENGTH;
}

/** Whole notices by default; an editor may leave one out or change its wording. */
export function GraphicNotices({
  notices,
  originals,
  onChange
}: {
  notices: readonly NoticeDraft[];
  originals: readonly string[];
  onChange: (notices: NoticeDraft[]) => void;
}) {
  const [opened, setOpened] = useState<number | null>(null);

  function update(index: number, change: Partial<NoticeDraft>) {
    onChange(
      notices.map((notice, position) =>
        position === index ? { ...notice, ...change } : notice
      )
    );
  }

  return (
    <section aria-labelledby="graphic-notices">
      <h3 id="graphic-notices">Oznamy</h3>
      <ul className={graphics.notices}>
        {notices.map((notice, index) => {
          const open = opened === index;
          const short = shortenNotice(notice.text);
          const tooLong = isNoticeTooLong(notice);
          return (
            <li key={index} data-included={notice.included}>
              <div className={graphics.noticeRow}>
                <label className={graphics.noticeChoice}>
                  <input
                    type="checkbox"
                    checked={notice.included}
                    onChange={(event) =>
                      update(index, { included: event.target.checked })
                    }
                  />
                  <span className="srOnly">Zahrnúť oznam {index + 1}</span>
                </label>
                <button
                  type="button"
                  className={graphics.noticeToggle}
                  aria-expanded={open}
                  aria-controls={`notice-editor-${index}`}
                  aria-label={`Upraviť oznam ${index + 1}`}
                  onClick={() => setOpened(open ? null : index)}
                >
                  <span>{notice.text.trim() || "Prázdny oznam"}</span>
                  <Icon name="chevron" size={18} />
                </button>
              </div>
              {open ? (
                <div
                  id={`notice-editor-${index}`}
                  className={graphics.noticeEditor}
                >
                  <div className={styles.field}>
                    <textarea
                      aria-label={`Oznam ${index + 1}`}
                      rows={7}
                      value={notice.text}
                      aria-invalid={tooLong}
                      onChange={(event) =>
                        update(index, { text: event.target.value })
                      }
                    />
                    {tooLong ? (
                      <small className={graphics.tooLong} role="alert">
                        Text je príliš dlhý, skráťte ho najviac na{" "}
                        {MAX_NOTICE_LENGTH} znakov.
                      </small>
                    ) : null}
                  </div>
                  <div className={graphics.noticeActions}>
                    {short !== notice.text ? (
                      <button
                        type="button"
                        className={styles.quietLink}
                        onClick={() => update(index, { text: short })}
                      >
                        Skrátiť
                      </button>
                    ) : null}
                    {notice.text !== originals[index] ? (
                      <button
                        type="button"
                        className={styles.quietLink}
                        onClick={() =>
                          update(index, { text: originals[index] })
                        }
                      >
                        Vrátiť pôvodný text
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
