import { createHash, timingSafeEqual } from "node:crypto";
import { getDatabase, isPublished, listPosts } from "./store.ts";
import { postPath, type Post } from "./types.ts";
import { BlogError } from "./validation.ts";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function requireOpsJournalBridge(request: Request) {
  const token = process.env.OPS_JOURNAL_BRIDGE_TOKEN;
  const supplied = request.headers.get("authorization") ?? "";
  if (!token || token.length < 32 || supplied.length > 1024 ||
    !timingSafeEqual(digest(supplied), digest(`Bearer ${token}`))) {
    throw new BlogError(401, "دسترسی به فهرست مجله وجود ندارد.");
  }
}

function effectiveStatus(post: Post): "published" | "draft" | "scheduled" {
  if (post.status !== "published") return "draft";
  if (post.publishedAt && Date.parse(post.publishedAt) > Date.now()) return "scheduled";
  return "published";
}

function serializeRow(post: Post) {
  const status = effectiveStatus(post);
  const ts = post.publishedAt ? Date.parse(post.publishedAt) : Date.parse(post.updatedAt || post.createdAt);
  return {
    id: post.id,
    kind: post.kind,
    slug: post.slug,
    title: post.title,
    meta: post.category || (post.kind === "article" ? "نوشته" : "صفحه"),
    detail: post.author,
    status,
    date: Number.isFinite(ts) ? ts : Date.now(),
    href: isPublished(post) ? postPath(post) : "",
    image: post.coverImage,
    featured: post.featured,
    version: post.version,
  };
}

export function journalForOperations(params: URLSearchParams) {
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const pageSize = 20;
  const query = params.get("q")?.slice(0, 200);
  const includeAll = params.get("includeAll") === "1";
  const statusFilter = params.get("status") ?? "";

  let posts: Post[];
  let total: number;

  if (!includeAll) {
    const listed = listPosts({ publishedOnly: true, query, page, pageSize });
    posts = listed.posts;
    total = listed.total;
  } else {
    const conditions: string[] = [];
    const values: (string | number)[] = [];
    const now = new Date().toISOString();
    if (statusFilter === "published") {
      conditions.push("status='published' AND published_at<>'' AND published_at<=?");
      values.push(now);
    } else if (statusFilter === "draft") {
      conditions.push("status='draft'");
    } else if (statusFilter === "scheduled") {
      conditions.push("status='published' AND published_at>?");
      values.push(now);
    }
    if (query?.trim()) {
      const q = query.trim().slice(0, 200);
      conditions.push("(instr(lower(json_extract(data,'$.title')),lower(?))>0 OR instr(lower(json_extract(data,'$.excerpt')),lower(?))>0 OR instr(lower(json_extract(data,'$.body')),lower(?))>0 OR instr(lower(slug),lower(?))>0)");
      values.push(q, q, q, q);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const db = getDatabase();
    total = Number(db.prepare(`SELECT count(*) AS total FROM posts ${where}`).get(...values)?.total ?? 0);
    posts = db.prepare(
      `SELECT data FROM posts ${where} ORDER BY CASE WHEN status='draft' THEN 0 ELSE 1 END, updated_at DESC, published_at DESC, id ASC LIMIT ? OFFSET ?`,
    ).all(...values, pageSize, Math.min(Number.MAX_SAFE_INTEGER, (page - 1) * pageSize))
      .map(row => JSON.parse(String((row as { data: string }).data)) as Post);
  }

  const rows = posts.map(serializeRow);

  // Only the trusted operations service can request global draft and schedule counts.
  if (params.get("privateCounts") !== "1") return { rows, total, page, pageSize };
  const counts = getDatabase().prepare(`
    SELECT COUNT(CASE WHEN status='draft' THEN 1 END) AS drafts,
           COUNT(CASE WHEN status='published' AND published_at>? THEN 1 END) AS scheduled
    FROM posts
  `).get(new Date().toISOString());
  return {
    rows, total, page, pageSize,
    privateCounts: {
      drafts: Number(counts?.drafts ?? 0),
      scheduled: Number(counts?.scheduled ?? 0),
    },
  };
}
