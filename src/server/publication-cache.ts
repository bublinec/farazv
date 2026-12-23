import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import type { RecordKind } from "@/content/documents";
import { bulletinRefreshSeconds } from "./bulletin-cache";

const allPublished = "parish-published";

// Articles can also appear on the home page alongside news, notices and events.
function publicationTag(kind: RecordKind) {
  return kind === "bulletin" || kind === "settings" || kind === "page"
    ? `parish-${kind}`
    : "parish-editorial";
}

export function publishedCacheOptions(kind: RecordKind) {
  return {
    tags: [allPublished, publicationTag(kind)],
    revalidate: kind === "bulletin" ? bulletinRefreshSeconds : 6 * 60 * 60
  };
}

export function invalidatePublishedContent(kind?: RecordKind) {
  revalidateTag(kind ? publicationTag(kind) : allPublished, { expire: 0 });
  if (!kind) revalidatePath("/", "layout");
}

/** A committed write remains successful even if cache invalidation fails. */
export function publicationResponse<T extends { kind: RecordKind }>(
  record: T
): T & { cacheWarning?: string } {
  try {
    invalidatePublishedContent(record.kind);
    return record;
  } catch {
    return {
      ...record,
      cacheWarning:
        "Zmena je uložená. Obnovenie verejnej stránky sa nepodarilo; skúste obnoviť zobrazenie znova."
    };
  }
}
