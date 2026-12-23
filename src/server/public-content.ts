import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import type { CalendarDate } from "@/content/types";
import type {
  EditorialDocument,
  EditorialRecordKind,
  SettingsDocument
} from "@/content/documents";
import * as fixtures from "@/content/fixtures";
import type { PageDocument, PublicPageLink } from "@/content/page-documents";
import { saintCharbel } from "@/content/saint-charbel";
import {
  allEditorialSummaries,
  decodeCursor,
  editorialPage,
  InvalidEditorialCursor
} from "@/lib/editorial";
import { editorialRecordPath } from "@/lib/record-routing";
import * as store from "./published-store";
import { ContentUnavailableError } from "./errors";
import { builtInPageRoutes } from "./page-seed";
import { publishedCacheOptions } from "./publication-cache";
import { readBulletinWindow } from "./bulletin-cache";

export function isFixtureMode() {
  return (
    process.env.CONTENT_SOURCE === "fixtures" &&
    process.env.VERCEL_ENV !== "production" &&
    process.env.SITE_INDEXING_ENABLED !== "true"
  );
}

// Start with a new namespace so entries from before the per-kind tags expire.
const cacheNamespace = createHash("sha256")
  .update("published-v2:")
  .update(process.env.DATABASE_URL || "unconfigured")
  .digest("hex")
  .slice(0, 16);

const cachedSettings = unstable_cache(
  store.getPublishedSettings,
  ["parish-settings-v1", cacheNamespace],
  publishedCacheOptions("settings")
);

const cachedPage = unstable_cache(
  store.getPublishedEditorialPage,
  ["parish-editorial-v6", cacheNamespace],
  publishedCacheOptions("article")
);

const cachedEntry = unstable_cache(
  store.getPublishedEntry,
  ["parish-entry-v3", cacheNamespace],
  publishedCacheOptions("article")
);

const cachedActivePosts = unstable_cache(
  store.getPublishedActivePosts,
  ["parish-active-posts-v2", cacheNamespace],
  publishedCacheOptions("news")
);

const cachedBulletins = unstable_cache(
  async (monday: CalendarDate) => ({
    bulletins: await store.getPublishedBulletins(monday),
    checkedAt: Date.now()
  }),
  ["parish-bulletins-v3", cacheNamespace],
  publishedCacheOptions("bulletin")
);

const cachedPages = unstable_cache(
  store.getPublishedPages,
  ["parish-pages-v1", cacheNamespace],
  publishedCacheOptions("page")
);

const cachedPageLinks = unstable_cache(
  store.getPublishedPageLinks,
  ["parish-page-links-v1", cacheNamespace],
  publishedCacheOptions("page")
);

export const getPublicSitemapEntries = unstable_cache(
  store.getPublishedSitemapEntries,
  ["parish-sitemap-v1", cacheNamespace],
  publishedCacheOptions("article")
);

async function read<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof InvalidEditorialCursor) throw error;
    throw new ContentUnavailableError();
  }
}

export const getPublicSettings = cache(
  async (): Promise<SettingsDocument | null> => {
    if (isFixtureMode())
      return {
        ...fixtures.siteSettings,
        regularSchedule: fixtures.regularSchedule,
        donationQr: {
          src: "/media/donations-qr.png",
          width: 260,
          height: 260,
          alt: "QR kód pre príspevok na chod farnosti"
        }
      };
    return read(cachedSettings);
  }
);

export async function getPublicEditorialPage(
  kind: "article" | "news",
  cursor?: string | null,
  activeOn?: CalendarDate
) {
  if (isFixtureMode())
    return editorialPage(fixtureEditorialEntries(kind, activeOn), cursor, kind);
  return read(() => cachedPage(kind, cursor, activeOn));
}

export async function getPublicActivePosts(today: CalendarDate) {
  if (isFixtureMode())
    return allEditorialSummaries(fixtureEditorialEntries("news", today));
  return read(() => cachedActivePosts(today));
}

function fixtureEditorialEntries(
  kind: "article" | "news",
  activeOn?: CalendarDate
) {
  const entries =
    kind === "article"
      ? fixtures.articles
      : [
          ...fixtures.news.map((entry) => {
            const poster = fixtures.posters.find(
              (item) => item.href === editorialRecordPath("news", entry.slug)
            );
            return {
              ...entry,
              posterExpiresOn: poster?.expiresOn
            };
          }),
          ...fixtures.notices.map((entry) => ({
            ...entry,
            href: editorialRecordPath("notice", entry.slug),
            posterExpiresOn: undefined
          }))
        ];
  return entries.filter(
    (entry) =>
      (kind === "article" || entry.slug !== saintCharbel.formerPostSlug) &&
      (!activeOn ||
        !("posterExpiresOn" in entry) ||
        !entry.posterExpiresOn ||
        entry.posterExpiresOn >= activeOn)
  );
}

export function parsePublicCursor(params: URLSearchParams) {
  for (const key of params.keys())
    if (key !== "cursor") throw new InvalidEditorialCursor();
  if (params.getAll("cursor").length > 1 || params.get("cursor") === "")
    throw new InvalidEditorialCursor();
  const cursor = params.get("cursor");
  if (cursor) decodeCursor(cursor);
  return cursor;
}

export const getPublicEntry = cache(
  async (
    kind: EditorialRecordKind,
    slug: string
  ): Promise<EditorialDocument | null> => {
    if (isFixtureMode()) {
      const entry =
        (kind === "article"
          ? fixtures.articles
          : kind === "notice"
          ? fixtures.notices
          : kind === "news"
          ? fixtures.news
          : []
        ).find((entry) => entry.slug === slug) ?? null;
      if (!entry) return null;
      const poster = fixtures.posters.find(
        (item) => item.href === editorialRecordPath(kind, slug)
      );
      return {
        ...entry,
        ...(poster ? { isPoster: true } : {})
      };
    }
    return read(() => cachedEntry(kind, slug));
  }
);

export async function getPublicBulletins(now: Date) {
  if (isFixtureMode()) {
    return readBulletinWindow(now, async (monday) => ({
      bulletins: fixtures.getFixtureBulletins(monday),
      checkedAt: now.getTime()
    }));
  }
  return read(() => readBulletinWindow(now, cachedBulletins));
}

/**
 * Published CMS versions of sacrament and service pages. Without a database
 * (fixtures, outage) the source-controlled pages remain the public version.
 */
export const getPublicPages = cache(async (): Promise<PageDocument[]> => {
  if (isFixtureMode() || !process.env.DATABASE_URL) return [];

  try {
    return await cachedPages();
  } catch {
    console.error("Published pages unavailable; using source-controlled pages");
    return [];
  }
});

export async function getPublicPage(route: string) {
  return (await getPublicPages()).find((page) => page.route === route) ?? null;
}

/** Pages added in the administration, for menus, homepage cards and sitemap. */
export const getPublicPageLinks = cache(async (): Promise<PublicPageLink[]> => {
  if (isFixtureMode() || !process.env.DATABASE_URL) return [];

  try {
    const builtInRoutes = builtInPageRoutes();
    return (await cachedPageLinks()).filter(
      (page) => !builtInRoutes.has(page.route)
    );
  } catch {
    console.error("Published navigation unavailable; using built-in links");
    return [];
  }
});
