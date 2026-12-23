"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import styles from "./Admin.module.css";
import graphics from "./BulletinGraphics.module.css";

export interface ViewedPicture {
  label: string;
  filename: string;
  url?: string;
}

/** Large preview for proofreading, moving through pictures like through stories. */
export function GraphicViewer({
  pictures,
  index,
  onMove,
  onClose
}: {
  pictures: readonly ViewedPicture[];
  index: number;
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = pictures[index];

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={graphics.viewer}
      aria-label={`Náhľad obrázka: ${picture.label}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" && index > 0) onMove(index - 1);
        if (event.key === "ArrowRight" && index < pictures.length - 1)
          onMove(index + 1);
      }}
    >
      <div className={graphics.viewerBar}>
        <p aria-live="polite">
          <strong>{picture.label}</strong>{" "}
          <span>
            {index + 1} z {pictures.length}
          </span>
        </p>
        <button
          type="button"
          className={graphics.viewerButton}
          aria-label="Zavrieť náhľad"
          onClick={() => dialog.current?.close()}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className={graphics.viewerPicture}>
        {picture.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.url} alt={`Zväčšený obrázok: ${picture.label}`} />
        ) : (
          <p role="status">Kreslím obrázok…</p>
        )}
      </div>
      <div className={graphics.viewerBar}>
        <button
          type="button"
          className={graphics.viewerButton}
          aria-label="Predchádzajúci obrázok"
          disabled={index === 0}
          onClick={() => onMove(index - 1)}
        >
          <Icon name="arrow-left" />
        </button>
        {picture.url ? (
          <a
            href={picture.url}
            download={picture.filename}
            className={styles.button}
          >
            <Icon name="download" size={18} />
            Stiahnuť
          </a>
        ) : null}
        <button
          type="button"
          className={graphics.viewerButton}
          aria-label="Ďalší obrázok"
          disabled={index === pictures.length - 1}
          onClick={() => onMove(index + 1)}
        >
          <Icon name="arrow-right" />
        </button>
      </div>
    </dialog>
  );
}
