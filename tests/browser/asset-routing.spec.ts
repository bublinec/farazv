import { expect, test } from "@playwright/test";

test("both Apple touch icon aliases return the parish icon", async ({
  request
}) => {
  const icon = await request.get("/apple-icon.png");
  expect(icon.status()).toBe(200);

  for (const url of [
    "/apple-touch-icon.png",
    "/apple-touch-icon-precomposed.png"
  ]) {
    const response = await request.get(url, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
    expect(await response.body()).toEqual(await icon.body());
  }
});

test("public assets take precedence over the static missing-file response", async ({
  request
}) => {
  for (const url of [
    "/media/donations-qr.png",
    "/fonts/source-serif-4-variable.woff2",
    "/images/church-tower.png",
    "/icons/church-192.png"
  ]) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^(image|font)\//);
  }

  for (const url of [
    "/media/missing.png",
    "/cms/images/old-photo.jpg?v=1",
    "/static/old/file.js"
  ]) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(404);
    expect(response.headers()["content-type"]).toContain("text/plain");
  }

  const missingPage = await request.get("/cms/index.php/missing-page");
  expect(missingPage.status()).toBe(404);
  expect(missingPage.headers()["content-type"]).toContain("text/html");
});
