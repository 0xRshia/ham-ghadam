import { origin } from "@/lib/config";
import { journalAnalyticsOrigins } from "@/lib/journal-analytics";

export function JournalAnalytics() {
  const site = new URL(origin());
  if (site.protocol !== "https:" || !Object.hasOwn(journalAnalyticsOrigins, site.host)) return null;
  const source = `${journalAnalyticsOrigins[site.host]}/ops-analytics.js?v=journal`;
  return <script dangerouslySetInnerHTML={{ __html: `(() => {
    if (navigator.globalPrivacyControl === true ||
      [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(value => value === "1" || value === "yes")) return;
    const script = document.createElement("script");
    script.src = ${JSON.stringify(source)};
    script.referrerPolicy = "no-referrer";
    document.head.append(script);
  })();` }} />;
}
