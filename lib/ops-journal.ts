import { config } from "@/db";

type JournalPayload = {
  rows: { id: string; title: string; meta: string; detail: string; status: string; date: number; href: string; image?: string }[];
  total: number;
  page: number;
  pageSize: number;
  privateCounts?: { drafts: number; scheduled: number };
};

function journalOrigin(appOrigin: string | undefined) {
  if (!appOrigin || !URL.canParse(appOrigin)) return null;
  const app = new URL(appOrigin);
  if (app.origin === "https://web.hmghadam.app") return "https://hmghadam.app";
  if (app.origin === "https://stage.hmghadam.app") return "https://blog-stage.hmghadam.app";
  if (["localhost", "127.0.0.1", "[::1]"].includes(app.hostname)) return "http://localhost:9090";
  return null;
}

export async function listOpsJournal({ q, page, canReadPrivate }: { q: string; page: number; canReadPrivate: boolean }) {
  const { APP_ORIGIN, OPS_JOURNAL_BRIDGE_TOKEN: token } = config();
  const origin = journalOrigin(APP_ORIGIN);
  if (!origin || !token || token.length < 32) return null;

  const url = new URL("/api/ops/journal", origin);
  url.searchParams.set("page", String(page));
  if (q) url.searchParams.set("q", q.slice(0, 200));
  if (canReadPrivate) url.searchParams.set("privateCounts", "1");
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const journal: JournalPayload = await response.json();
    if (!Array.isArray(journal.rows) || !Number.isSafeInteger(journal.total) ||
      !Number.isSafeInteger(journal.page) || !Number.isSafeInteger(journal.pageSize)) return null;
    const rows = journal.rows.map(({ id, title, meta, detail, status, date, href, image }) => ({
      id, title, meta, detail, status, date,
      href: /^\/(?:blog|pages)\/[^/\\?#]+$/.test(href) ? new URL(href, origin).href : undefined,
      image: image && /^\/media\/[^/\\?#]+$/.test(image) ? new URL(image, origin).href : undefined,
    }));
    return {
      rows, total: journal.total, page: journal.page, pageSize: journal.pageSize,
      manageHref: origin + "/admin",
      privateCounts: canReadPrivate ? journal.privateCounts : undefined,
    };
  } catch {
    return null;
  }
}
