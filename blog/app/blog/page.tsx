import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JournalArchive } from "@/components/journal-archive";
import { JournalControls } from "@/components/journal-controls";
import { JournalFrame } from "@/components/journal-frame";
import { magazineCards } from "@/lib/magazine";
import { absoluteUrl } from "@/lib/seo";
import { allPublishedPosts, getSettings, listPosts } from "@/lib/store";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function filters(values: Record<string, string | string[] | undefined>) {
  const page = Number(values.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) notFound();
  return {
    page,
    query: typeof values.q === "string" ? values.q.slice(0, 200) : "",
    category: typeof values.category === "string" ? values.category.slice(0, 80) : "",
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const { page, query, category } = filters(params);
  const settings = getSettings();
  const journalTitle = settings.articlesTitle === "تازه‌ترین نوشته‌ها" ? "مجلهٔ هم‌قدم" : settings.articlesTitle;
  return {
    title: `${journalTitle}${page > 1 ? ` — صفحه ${page}` : ""} | ${settings.siteName}`,
    description: settings.seoDescription,
    alternates: { canonical: absoluteUrl(`/blog${page > 1 && !query && !category ? `?page=${page}` : ""}`) },
    robots: { index: !query && !category && params.saved !== "1", follow: true },
  };
}

export default async function Blog({ searchParams }: Props) {
  const { page, query, category } = filters(await searchParams);
  const settings = getSettings();
  if (page > 1) {
    const paged = listPosts({ kind: "article", publishedOnly: true, query, category, page, pageSize: 12 });
    if (paged.posts.length === 0) notFound();
  }
  return <JournalFrame settings={settings} reading={false}>
    <JournalArchive entries={magazineCards(allPublishedPosts(), true)} query={query} category={category} path="/blog" />
    <JournalControls />
  </JournalFrame>;
}
