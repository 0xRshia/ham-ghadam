import { boundary, json } from "@/lib/http";
import { allPublishedPosts } from "@/lib/store";
import { postPath } from "@/lib/types";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";

export const dynamic = "force-dynamic";

// Search the published text and photo captions without sending source Markdown,
// media paths or the full article to the client. The home shelf needs no index.
function searchTerms(markdown: string) {
  const text = fromMarkdown(markdown).children
    .map(block => toString(block, { includeHtml: false, includeImageAlt: true }))
    .join(" ");
  return [...new Set(text.match(/[\p{L}\p{M}\p{N}\u200c]+/gu))].join(" ");
}

export function GET(request: Request) {
  return boundary(() => {
    const articles = allPublishedPosts().filter(post => post.kind === "article");
    const home = new URL(request.url).searchParams.get("view") === "home";
    const posts = (home ? articles.slice(0, 3) : articles).map(post => ({
      slug: post.slug,
      href: postPath(post),
      title: post.title,
      category: post.category,
      author: post.author,
      excerpt: post.excerpt,
      coverImage: post.coverImage,
      coverAlt: post.coverAlt,
      ...(!home && { searchTerms: searchTerms(post.body) }),
      minutes: Math.max(1, Math.ceil(post.body.split(/\s+/).length / 200)),
    }));
    return json({ posts });
  });
}
