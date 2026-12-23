import {
  MAX_NOTICE_LENGTH,
  MAX_NOTICES,
  buildGraphicSlides,
  isGraphicFormat
} from "@/lib/bulletin-graphics";
import { isFeastChoice, type FeastChoice } from "@/lib/feast-days";
import { adminResponse, readJson } from "@/server/admin-http";
import { completeLiturgy } from "@/server/bulletin-graphics/liturgy";
import { renderBulletinGraphic } from "@/server/bulletin-graphics/render";
import { getRecord } from "@/server/content-store";
import { ContentError } from "@/server/errors";

export const dynamic = "force-dynamic";

function readNotices(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length > MAX_NOTICES ||
    !value.every((text): text is string => typeof text === "string")
  )
    throw new ContentError(400, "Neplatný zoznam oznamov.", "INVALID_BODY");
  if (value.some((text) => text.trim().length > MAX_NOTICE_LENGTH))
    throw new ContentError(
      400,
      `Skráťte oznam najviac na ${MAX_NOTICE_LENGTH} znakov.`,
      "NOTICE_TOO_LONG"
    );
  return value;
}

function readFeasts(value: unknown): FeastChoice[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 7 || !value.every(isFeastChoice))
    throw new ContentError(400, "Neplatné označenie dní.", "INVALID_BODY");
  return value;
}

/** Draws one picture from a saved week. Nothing is stored or published. */
export function POST(request: Request) {
  return adminResponse(request, async () => {
    const { id, format, announcements, feasts, index } = await readJson(
      request
    );
    if (typeof id !== "string" || !isGraphicFormat(format))
      throw new ContentError(400, "Neplatný formát grafiky.", "INVALID_BODY");
    const notices = readNotices(announcements);
    const choices = readFeasts(feasts);

    const record = await getRecord(id);
    if (record?.kind !== "bulletin")
      throw new ContentError(404, "Oznamy sa nenašli.", "NOT_FOUND");

    const { weekStart, days } = record.draft;
    const slides = buildGraphicSlides({ days }, notices, format, choices);
    const slide = typeof index === "number" ? slides[index] : undefined;
    if (!slide)
      throw new ContentError(400, "Obrázok neexistuje.", "INVALID_BODY");

    if (slide.kind === "announcements")
      return renderBulletinGraphic(slide, format, weekStart);

    // Completed titles never change the order or number of pictures.
    const completed = await completeLiturgy(days);
    return renderBulletinGraphic(
      buildGraphicSlides({ days: completed }, [], format, choices)[
        index as number
      ],
      format,
      weekStart
    );
  });
}
