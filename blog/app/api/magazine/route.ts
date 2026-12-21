import { boundary, json } from "@/lib/http";
import { allPublishedPosts } from "@/lib/store";
import { postPath } from "@/lib/types";

export const dynamic = "force-dynamic";

// The public archive and home shelf share the CMS publication clock. Only
// return the card fields, never editor metadata, the article body or pages.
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
      minutes: Math.max(1, Math.ceil(post.body.split(/\s+/).length / 200)),
    }));
    return json({ posts });
  });
}
