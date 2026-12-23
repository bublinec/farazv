import type { MetadataRoute } from "next";
import { siteConfig } from "@/content/site";
import { publicEditorialSitemap } from "@/lib/sitemap";
import { informationPages } from "@/content/information";
import { hospitalMinistry } from "@/content/hospital-ministry";
import { altarRestoration } from "@/content/altar-restoration";
import { isPublicRelease } from "@/lib/seo";
import {
  getPublicPageLinks,
  getPublicSitemapEntries
} from "@/server/public-content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isPublicRelease()) return [];

  const [links, records] = await Promise.all([
    getPublicPageLinks(),
    getPublicSitemapEntries()
  ]);
  const pages: MetadataRoute.Sitemap = [
    "",
    "/farnost/farske-oznamy",
    hospitalMinistry.href,
    altarRestoration.href,
    "/farnost/nase-spolocenstvo",
    "/podnety",
    ...informationPages.map((page) => `/${page.slug}`),
    ...links.map((page) => `/${page.route}`)
  ].map((path) => ({ url: new URL(path || "/", siteConfig.url).href }));

  pages.push(...publicEditorialSitemap(records));

  return Array.from(new Map(pages.map((page) => [page.url, page])).values());
}
