import type { NextConfig } from "next";
import path from "node:path";
import { saintCharbel } from "./src/content/saint-charbel";
import { altarRestoration } from "./src/content/altar-restoration";

const config: NextConfig = {
  poweredByHeader: false,
  distDir:
    process.env.FARAZV_PREVIEW_DEV === "true" ? ".next-preview" : ".next",
  // Both loopback names are used by local browser tests and developer previews.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: { root: path.resolve(import.meta.dirname) },
  serverExternalPackages: ["word-extractor"],
  // Binary extraction runs in an isolated worker with native package resolution.
  outputFileTracingIncludes: {
    "/api/admin/bulletins/graphics": [
      "./src/server/bulletin-graphics/assets/**/*"
    ],
    "/api/admin/bulletins/import": [
      "./node_modules/word-extractor/**/*",
      "./node_modules/saxes/**/*",
      "./node_modules/xmlchars/**/*",
      "./node_modules/yauzl/**/*",
      "./node_modules/fd-slicer/**/*",
      "./node_modules/pend/**/*",
      "./node_modules/buffer-crc32/**/*"
    ]
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()"
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
          }
        ]
      },
      {
        // Private page previews may be framed only by the administration itself.
        source: "/admin/nahlad/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'"
          }
        ]
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" }
        ]
      }
    ];
  },
  async rewrites() {
    // Let public files and existing redirects win before the page catch-all.
    return {
      afterFiles: [
        { source: "/apple-touch-icon.png", destination: "/apple-icon.png" },
        {
          source: "/apple-touch-icon-precomposed.png",
          destination: "/apple-icon.png"
        },
        {
          source:
            "/:folder(fonts|icons|images|media|static|cms)/:file(.*\\.(?:avif|gif|ico|jpe?g|png|svg|webp|woff2?|css|js|pdf))",
          destination: "/missing-asset"
        }
      ]
    };
  },
  async redirects() {
    return [
      {
        source: `/prispevky/${altarRestoration.postSlug}`,
        destination: altarRestoration.href,
        permanent: true
      },
      {
        source: "/farnost/galeria",
        destination: "/farnost/kostol-sv-alzbety#galeria",
        permanent: true
      },
      {
        source: "/farnost/virtualna-prehliadka",
        destination: "/farnost/kostol-sv-alzbety#virtualna-prehliadka",
        permanent: true
      },
      {
        source: `/prispevky/${saintCharbel.formerPostSlug}`,
        destination: `/#${saintCharbel.sectionId}`,
        permanent: true
      },
      {
        source: "/birmovanci",
        destination: "/sviatosti/sviatost-birmovania",
        permanent: true
      },
      {
        source: "/design/:path*",
        destination: "/",
        permanent: false
      },
      {
        source: "/cms/index.php/farnost/farske-oznamy",
        destination: "/farnost/farske-oznamy",
        permanent: true
      },
      {
        source: "/cms/index.php/farnost/kontakt",
        destination: "/kontakt",
        permanent: true
      },
      { source: "/cms/index.php", destination: "/", permanent: true },
      { source: "/cms", destination: "/", permanent: true }
    ];
  }
};

export default config;
