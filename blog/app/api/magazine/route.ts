import { boundary, json } from "@/lib/http";
import { allPublishedPosts } from "@/lib/store";
import { postPath } from "@/lib/types";
import { searchTerms } from "@/lib/magazine";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return boundary(() => {
    const articles = allPublishedPosts().filter(post => post.kind === "article");
    const view = new URL(request.url).searchParams.get("view");
    const home = view === "home";
    const posts = (home ? articles.slice(0, 3) : articles).map(post => ({
      slug: post.slug,
      href: postPath(post),
      title: post.title,
      category: post.category,
      author: post.author,
      excerpt: post.excerpt,
      coverImage: post.coverImage,
      coverAlt: post.coverAlt,
      ...(!home && { publishedAt: post.publishedAt }),
      ...(!home && view !== "related" && { searchTerms: searchTerms(post.body) }),
      minutes: Math.max(1, Math.ceil(post.body.split(/\s+/).length / 200)),
    }));
    return json({ posts });
  });
}
