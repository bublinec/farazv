import { useEffect, useRef, useState } from "react";
import type { GraphicFormat, GraphicSlide } from "@/lib/bulletin-graphics";
import type { FeastChoice } from "@/lib/feast-days";
import { readAdminJson } from "../admin-api";

export interface DrawnPicture {
  url: string;
  blob: Blob;
}

/** Two at a time keep the shared server responsive. */
const PARALLEL_REQUESTS = 2;

/**
 * Draws one picture per slide. A slide with the same content keeps its picture,
 * so a small text change redraws only what really looks different.
 */
export function useGraphicPictures({
  id,
  format,
  slides,
  announcements,
  feasts
}: {
  id: string;
  format: GraphicFormat;
  slides: readonly GraphicSlide[];
  announcements: readonly string[];
  feasts: readonly FeastChoice[];
}) {
  const cache = useRef(new Map<string, DrawnPicture>());
  const [, setDrawn] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const drawn = cache.current;
    const controller = new AbortController();
    const keys = slides.map((slide) => pictureKey(slide, format));
    const waiting = keys.flatMap((key, index) =>
      drawn.has(key) ? [] : [{ key, index }]
    );
    setError("");

    async function drawNext(): Promise<void> {
      const next = waiting.shift();
      if (!next) return;

      const response = await fetch("/api/admin/bulletins/graphics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          format,
          announcements,
          feasts,
          index: next.index
        }),
        signal: controller.signal
      });
      if (!response.ok) {
        await readAdminJson(response, "Obrázok sa nepodarilo vytvoriť.");
        return;
      }

      const blob = await response.blob();
      if (controller.signal.aborted) return;
      drawn.set(next.key, { url: URL.createObjectURL(blob), blob });
      setDrawn((count) => count + 1);
      return drawNext();
    }

    Promise.all(Array.from({ length: PARALLEL_REQUESTS }, drawNext))
      .then(() => {
        if (controller.signal.aborted) return;
        // Everything visible is ready; older versions are no longer needed.
        for (const [key, picture] of drawn)
          if (!keys.includes(key)) {
            URL.revokeObjectURL(picture.url);
            drawn.delete(key);
          }
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        controller.abort();
        setError(
          cause instanceof Error
            ? cause.message
            : "Obrázky sa nepodarilo vytvoriť."
        );
      });

    return () => controller.abort();
  }, [announcements, attempt, feasts, format, id, slides]);

  useEffect(() => {
    const drawn = cache.current;
    return () => {
      drawn.forEach(({ url }) => URL.revokeObjectURL(url));
      drawn.clear();
    };
  }, []);

  return {
    pictures: slides.map((slide) =>
      cache.current.get(pictureKey(slide, format))
    ),
    error,
    retry: () => setAttempt((count) => count + 1)
  };
}

function pictureKey(slide: GraphicSlide, format: GraphicFormat) {
  return `${format}:${JSON.stringify(slide)}`;
}
