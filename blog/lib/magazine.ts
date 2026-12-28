import stories from "../tools/stories/index.json";
import { postPath, type Post } from "./types.ts";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";

export const assets = "/hamghadam-landing/v13";
export type Story = {
  slug: string; title: string; href: string; author: string; category: string;
  publishedAt: string; minutes: number; excerpt: string;
  coverImage: string; coverAlt: string; art: string;
  updatedAt?: string; event?: string[]; searchTerms?: string;
};

export const bundled: Story[] = stories.map(story => ({ ...story, href: `/magazine/${story.slug}/` }));

// Index published words and image captions, without including Markdown or media URLs.
export function searchTerms(markdown: string) {
  const text = fromMarkdown(markdown).children
    .map(block => toString(block, { includeHtml: false, includeImageAlt: true })).join(" ");
  return [...new Set(text.match(/[\p{L}\p{M}\p{N}\u200c]+/gu))].join(" ");
}

export function publishedStory(post: Post): Story {
  const original = bundled.find(item => item.slug === post.slug);
  return {
    slug: post.slug, title: post.title, href: postPath(post), publishedAt: post.publishedAt,
    author: post.author || "هم‌قدم", excerpt: post.excerpt,
    category: post.category === "ایونت" ? "گزارش رویداد" : post.category || original?.category || "مجلهٔ هم‌قدم",
    minutes: Math.max(1, Math.ceil(post.body.split(/\s+/).length / 200)),
    coverImage: post.coverImage || original?.coverImage || `${assets}/assets/guide-tehran.webp`,
    coverAlt: post.coverAlt || original?.coverAlt || "",
    art: post.coverImage ? "magazine-photo" : original?.art || "magazine-photo",
    event: original?.event,
  };
}

export function magazineCards(posts: Post[], searchable = false) {
  const cards = new Map(bundled.map(item => [item.slug, item]));
  for (const post of posts) {
    if (post.kind !== "article") continue;
    const card = publishedStory(post);
    const original = cards.get(post.slug);
    if (original) {
      // Retain the compact editorial headline and artwork, but open the current CMS article.
      card.title = original.title;
      card.coverImage = original.coverImage;
      card.coverAlt = original.coverAlt;
      card.art = original.art;
    }
    if (searchable) card.searchTerms = post.title + " " + searchTerms(post.body);
    cards.set(post.slug, card);
  }
  return [...cards.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export function relatedStories(story: Story, entries: Story[]) {
  return entries.filter(item => item.slug !== story.slug)
    .sort((a, b) => Number(b.category === story.category) - Number(a.category === story.category))
    .slice(0, 3);
}
