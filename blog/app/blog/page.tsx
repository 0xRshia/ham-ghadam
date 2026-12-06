import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JournalArchive, type ArchiveEntry } from "@/components/journal-archive";
import { JournalAnalytics } from "@/components/journal-analytics";
import { LandingFooter, LandingHeader } from "@/components/landing/home-content";
import { LandingTheme } from "@/components/landing/landing-theme";
import { absoluteUrl } from "@/lib/seo";
import { allPublishedPosts, getSettings, listPosts } from "@/lib/store";
import { postPath, type Post } from "@/lib/types";
import "@/components/landing/landing.css";
import "./journal-index.css";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const persianDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" });
const persianNumber = new Intl.NumberFormat("fa-IR");

function filters(values: Record<string, string | string[] | undefined>) {
  const page = Number(values.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) notFound();
  return {
    page,
    query: typeof values.q === "string" ? values.q.slice(0, 200) : "",
    category: typeof values.category === "string" ? values.category.slice(0, 80) : "",
  };
}

function firstInlineImage(body: string, coverImage: string): { src: string; alt: string } | null {
  const matches = body.matchAll(/!\[([^\]]*)\]\((\/media\/[^)\s]+)\)/g);
  for (const match of matches) {
    const src = match[2];
    if (src && src !== coverImage) return { src, alt: match[1] || "" };
  }
  return null;
}

function leadExcerpt(excerpt: string) {
  if (excerpt.length <= 200) return excerpt;
  const split = excerpt.search(/(?<=[.!؟?])\s+(?=\S)/);
  return split > 0 ? excerpt.slice(0, split) : excerpt;
}

function toArchiveEntry(post: Post, siteName: string): ArchiveEntry {
  const inlinePhoto = post.coverImage ? firstInlineImage(post.body, post.coverImage) : null;
  const minutes = Math.max(1, Math.ceil(post.body.split(/\s+/).length / 200));
  const plainBody = post.body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/[#*_`[\]()]/g, " ");
  return {
    id: post.id,
    slug: post.slug,
    href: postPath(post),
    title: post.title,
    excerpt: leadExcerpt(post.excerpt),
    author: post.author || siteName,
    category: post.category,
    topicLabel: post.category || siteName,
    publishedAt: post.publishedAt,
    dateLabel: persianDate.format(new Date(post.publishedAt)),
    readTimeLabel: `${persianNumber.format(minutes)} دقیقه مطالعه`,
    coverImage: post.coverImage,
    coverAlt: post.coverAlt,
    archiveImage: inlinePhoto?.src || post.coverImage,
    archiveAlt: inlinePhoto?.alt || post.coverAlt,
    featured: post.featured,
    searchText: [post.slug, post.title, post.author, post.category, post.excerpt, plainBody].join(" "),
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { page, query, category } = filters(await searchParams);
  const settings = getSettings();
  const journalTitle = settings.articlesTitle === "تازه‌ترین نوشته‌ها" ? "مجلهٔ هم‌قدم" : settings.articlesTitle;
  return {
    title: `${journalTitle}${page > 1 ? ` — صفحه ${page}` : ""} | ${settings.siteName}`,
    description: settings.seoDescription,
    alternates: { canonical: absoluteUrl(`/blog${page > 1 && !query && !category ? `?page=${page}` : ""}`) },
    robots: { index: !query && !category, follow: true },
  };
}

export default async function Blog({ searchParams }: Props) {
  const { page, query, category } = filters(await searchParams);
  const settings = getSettings();
  if (page > 1) {
    const paged = listPosts({ kind: "article", publishedOnly: true, query, category, page, pageSize: 12 });
    if (paged.posts.length === 0) notFound();
  }
  const published = allPublishedPosts()
    .filter(post => post.kind === "article")
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const categories = [...new Set(published.map(post => post.category).filter(Boolean))];
  const entries = published.map(post => toArchiveEntry(post, settings.siteName));

  return <div className="landing magazine-page">
    <JournalAnalytics />
    <LandingTheme />
    <LandingHeader settings={settings} archive />
    <main id="main" tabIndex={-1}>
      <JournalArchive
        entries={entries}
        categories={categories}
        initialQuery={query}
        initialCategory={category}
        emptyMessage={settings.emptyMessage}
      />
    </main>
    <LandingFooter settings={settings} archive />
  </div>;
}
