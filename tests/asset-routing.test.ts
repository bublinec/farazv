import assert from "node:assert/strict";
import test from "node:test";
import { config } from "../src/proxy";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

test("asset paths bypass the page proxy without skipping dotted pages or admin", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

  for (const url of [
    "/fonts/source-serif-4-variable.woff2",
    "/images/parish-church-mark.png",
    "/media/donations-qr.png",
    "/icons/church-192.png",
    "/cms/images/old.jpg",
    "/static/file.js",
    "/favicon.ico",
    "/icon.png?version=1",
    "/apple-icon.png",
    "/apple-touch-icon.png",
    "/apple-touch-icon-precomposed.png",
    "/manifest.webmanifest"
  ]) {
    assert.equal(matches(url), false, url);
  }

  for (const url of [
    "/admin/records/example.png",
    "/farnost/farske-oznamy",
    "/prispevky/novinky.2026",
    "/spolocenstva/nova-stranka",
    "/media-center",
    "/favicon.ico-details"
  ]) {
    assert.equal(matches(url), true, url);
  }
});
