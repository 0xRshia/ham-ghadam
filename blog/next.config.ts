import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { journalAnalyticsOrigins } from "./lib/journal-analytics.ts";

function contentSecurityPolicy(analyticsOrigin = "") {
  const analytics = analyticsOrigin ? ` ${analyticsOrigin}` : "";
  const evalScript = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return `default-src 'self'; script-src 'self' 'unsafe-inline'${evalScript}${analytics}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'${analytics}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`;
}

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  poweredByHeader: false,
  // Media authorization must be rechecked after unpublishing; disable optimizer caching.
  images: { unoptimized: true },
  // Metadata is cheap local SQL: put it in the initial head for every crawler.
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: contentSecurityPolicy() },
      ] },
      ...Object.entries(journalAnalyticsOrigins).map(([host, analyticsOrigin]) => ({
        source: "/blog/:slug?",
        has: [{ type: "host" as const, value: host.replaceAll(".", "\\.") }],
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy(analyticsOrigin) }],
      })),
      ...["/admin/:path*", "/api/:path*"].map(source => ({ source, headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Cache-Control", value: "private, no-store" },
      ] })),
    ];
  },
};
export default config;
