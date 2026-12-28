import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";
import { ArticleReader } from "@/components/article-reader";
import { JournalControls } from "@/components/journal-controls";
import { JournalFrame } from "@/components/journal-frame";
import { magazineCards, publishedStory, relatedStories } from "@/lib/magazine";
import { Markdown } from "@/components/markdown";
import { PersianDate } from "@/components/public";
import { publicPost } from "@/lib/public-post";
import { jsonLd, postMetadata, postStructuredData } from "@/lib/seo";
import { allPublishedPosts, getSettings } from "@/lib/store";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return postMetadata(publicPost("article", (await params).slug), getSettings());
}

export default async function ArticlePage({ params }: Props) {
  const post = publicPost("article", (await params).slug);
  const settings = getSettings();
  const story = publishedStory(post);
  const related = relatedStories(story, magazineCards(allPublishedPosts()));
  const sections: { id: string; label: string }[] = [];
  const headingIds = new Map<number, string>();
  for (const node of fromMarkdown(post.body).children) {
    if (node.type !== "heading" || !node.position) continue;
    const label = toString(node, { includeHtml: false }).trim();
    if (!label) continue;
    const id = `section-${sections.length + 1}`;
    sections.push({ id, label });
    headingIds.set(node.position.start.line, id);
  }

  return <JournalFrame settings={settings} reading>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(postStructuredData(post, settings)) }} />
    <ArticleReader story={story} related={related} sections={sections} path="/blog">
      <Markdown headingIds={headingIds}>{post.body}</Markdown>
      {post.updatedAt.slice(0, 10) !== post.publishedAt.slice(0, 10) &&
        <p className="article-updated">آخرین به‌روزرسانی <PersianDate value={post.updatedAt} /></p>}
    </ArticleReader>
    <JournalControls />
  </JournalFrame>;
}
