import { getDatabase, listPosts } from "./store.ts";
import { postPath } from "./types.ts";

export function journalForOperations(params: URLSearchParams) {
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const pageSize = 20;
  const query = params.get("q")?.slice(0, 200);
  const { posts, total } = listPosts({ publishedOnly: true, query, page, pageSize });
  const rows = posts.map(post => ({
    id: post.id,
    title: post.title,
    meta: post.category || (post.kind === "article" ? "نوشته" : "صفحه"),
    detail: post.author,
    status: "published",
    date: Date.parse(post.publishedAt),
    href: postPath(post),
    image: post.coverImage,
  }));

  // Only the trusted operations service can request global draft and schedule counts.
  if (params.get("privateCounts") !== "1") return { rows, total, page, pageSize };
  const counts = getDatabase().prepare(`
    SELECT COUNT(CASE WHEN status='draft' THEN 1 END) AS drafts,
           COUNT(CASE WHEN status='published' AND published_at>? THEN 1 END) AS scheduled
    FROM posts
  `).get(new Date().toISOString());
  return { rows, total, page, pageSize, privateCounts: {
    drafts: Number(counts?.drafts ?? 0),
    scheduled: Number(counts?.scheduled ?? 0),
  } };
}
