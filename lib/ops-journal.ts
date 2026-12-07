import { config } from "@/db";
import { ApiError } from "@/lib/server";

type JournalRow = {
  id: string;
  kind?: string;
  slug?: string;
  title: string;
  meta: string;
  detail: string;
  status: string;
  date: number;
  href: string;
  image?: string;
  featured?: boolean;
  version?: number;
};

type JournalPayload = {
  rows: JournalRow[];
  total: number;
  page: number;
  pageSize: number;
  privateCounts?: { drafts: number; scheduled: number };
};

export type OpsJournalPost = {
  id: string;
  kind: "article" | "page";
  status: "draft" | "published";
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  author: string;
  category: string;
  coverImage: string;
  coverAlt: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  noIndex: boolean;
  featured: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};

function journalOrigin(appOrigin: string | undefined) {
  if (!appOrigin || !URL.canParse(appOrigin)) return null;
  const app = new URL(appOrigin);
  if (app.origin === "https://web.hmghadam.app") return "https://hmghadam.app";
  if (app.origin === "https://stage.hmghadam.app") return "https://blog-stage.hmghadam.app";
  if (["localhost", "127.0.0.1", "[::1]"].includes(app.hostname)) return "http://localhost:9090";
  return null;
}

function bridgeConfig() {
  const { APP_ORIGIN, OPS_JOURNAL_BRIDGE_TOKEN: token } = config();
  const origin = journalOrigin(APP_ORIGIN);
  if (!origin || !token || token.length < 32) return null;
  return { origin, token };
}

function requireBridge() {
  const bridge = bridgeConfig();
  if (!bridge) throw new ApiError(503, "اتصال به مجله پیکربندی نشده است.");
  return bridge;
}

async function bridgeJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { origin, token } = requireBridge();
  const url = new URL(path, origin);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(503, "ارتباط با سرویس مجله برقرار نشد.");
  }
  const payload = await response.json().catch(() => ({ error: "پاسخ مجله قابل خواندن نبود." })) as T & { error?: string };
  if (!response.ok) {
    throw new ApiError(response.status >= 400 && response.status < 500 ? response.status : 503, payload.error || "عملیات مجله انجام نشد.");
  }
  return payload;
}

export async function listOpsJournal({
  q, page, status, canReadPrivate, includeAll = false,
}: { q: string; page: number; status?: string; canReadPrivate: boolean; includeAll?: boolean }) {
  const bridge = bridgeConfig();
  if (!bridge) return null;
  const { origin, token } = bridge;

  const url = new URL("/api/ops/journal", origin);
  url.searchParams.set("page", String(page));
  if (q) url.searchParams.set("q", q.slice(0, 200));
  if (canReadPrivate) url.searchParams.set("privateCounts", "1");
  if (includeAll && canReadPrivate) url.searchParams.set("includeAll", "1");
  if (status && ["published", "draft", "scheduled"].includes(status)) url.searchParams.set("status", status);
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const journal: JournalPayload = await response.json();
    if (!Array.isArray(journal.rows) || !Number.isSafeInteger(journal.total) ||
      !Number.isSafeInteger(journal.page) || !Number.isSafeInteger(journal.pageSize)) return null;
    const rows = journal.rows.map(({ id, kind, slug, title, meta, detail, status: rowStatus, date, href, image, featured, version }) => ({
      id, kind, slug, title, meta, detail, status: rowStatus, date, featured, version,
      href: href && /^\/(?:blog|pages)\/[^/\\?#]+$/.test(href) ? new URL(href, origin).href : undefined,
      image: image && /^\/media\/[^/\\?#]+$/.test(image) ? new URL(image, origin).href : undefined,
    }));
    return {
      rows, total: journal.total, page: journal.page, pageSize: journal.pageSize,
      manageHref: origin + "/admin",
      journalOrigin: origin,
      privateCounts: canReadPrivate ? journal.privateCounts : undefined,
    };
  } catch {
    return null;
  }
}

export async function getOpsJournalPost(id: string) {
  const { origin } = requireBridge();
  const data = await bridgeJson<{ post: OpsJournalPost }>(`/api/ops/journal/${encodeURIComponent(id)}`);
  return { ...data, journalOrigin: origin };
}

export async function createOpsJournalPost(payload: { post: Record<string, unknown>; publishNow?: boolean }) {
  return bridgeJson<{ post: OpsJournalPost; serverTime: string }>("/api/ops/journal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateOpsJournalPost(id: string, payload: { post: Record<string, unknown>; publishNow?: boolean }) {
  return bridgeJson<{ post: OpsJournalPost; serverTime: string }>(`/api/ops/journal/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteOpsJournalPost(id: string, version: number) {
  return bridgeJson<{ deleted: boolean }>(`/api/ops/journal/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version }),
  });
}

export async function uploadOpsJournalMedia(bytes: ArrayBuffer, contentType: string) {
  const { origin } = requireBridge();
  const data = await bridgeJson<{ url: string; width: number; height: number }>("/api/ops/journal/media", {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: bytes,
  });
  return { ...data, previewUrl: new URL(data.url, origin).href };
}
