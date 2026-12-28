// Render the same components as /blog, with checked-in editorial content only.
// The deployment host publishes these directory indexes directly from Git.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleReader } from "../components/article-reader";
import { JournalArchive } from "../components/journal-archive";
import { JournalFrame, initialTheme, journalStyles } from "../components/journal-frame";
import { assets, bundled, relatedStories, type Story } from "../lib/magazine";

const path = "/magazine/";
const origin = "https://hmghadam.app";
const entries = bundled.map(story => {
  const html = readFileSync(new URL(`./stories/${story.slug}.html`, import.meta.url), "utf8");
  const sections = Array.from(html.matchAll(/<h2 id="([^"]+)" tabindex="-1">([^<]+)<\/h2>/g),
    ([, id, label]) => ({ id, label }));
  if (new Set(sections.map(section => section.id)).size !== sections.length || sections.length !== html.match(/<h2\b/g)?.length)
    throw new Error(`Each heading needs a unique anchor in ${story.slug}`);
  // Example dialogues can mention unrelated topics. Index the main text and headings.
  const words = html.replace(/<div class="conversation">.*?<\/div>/gs, " ").replace(/<[^>]*>/g, " ").match(/[\p{L}\p{M}\p{N}\u200c]+/gu);
  return { ...story, html, sections, searchTerms: [...new Set(words)].join(" ") };
});

function render(story?: Story & { html: string; sections: { id: string; label: string }[] }) {
  const url = origin + (story?.href || path);
  const title = story?.title || "مجلهٔ هم‌قدم";
  const description = story?.excerpt || "گزارش رویدادها، راهنمای تجربه‌ها و داستان هم‌قدم.";
  const html = renderToStaticMarkup(<html lang="fa" dir="rtl">
    {/* eslint-disable-next-line @next/next/no-head-element -- standalone directory index served by Nginx */}
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
      <meta name="theme-color" content="#ffffff" />
      <title>{story ? title + " | مجلهٔ هم‌قدم" : title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:locale" content="fa_IR" />
      <meta property="og:type" content={story ? "article" : "website"} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={origin + (story?.coverImage || entries[0].coverImage)} />
      {story && <meta property="og:image:alt" content={story.coverAlt} />}
      {story && <meta property="article:published_time" content={story.publishedAt} />}
      {story?.updatedAt && <meta property="article:modified_time" content={story.updatedAt} />}
      {["light", "dark"].map(mode => <link key={mode} rel="icon" type="image/png" sizes="128x128"
        href={`${assets}/assets/favicon${mode === "dark" ? "-dark" : ""}.png`} media={`(prefers-color-scheme: ${mode})`} />)}
      <link rel="preload" href={assets + "/assets/darbareh.woff2"} as="font" type="font/woff2" crossOrigin="anonymous" />
      <script dangerouslySetInnerHTML={{ __html: initialTheme }} />
      {journalStyles.map(name => <link key={name} rel="stylesheet" href={`${assets}/${name}.css`} />)}
      <script src={assets + "/phone-nav.js"} defer />
      <script type="module" defer src={assets + "/magazine.js"} />
    </head>
    <body>
      <a className="skip" href="#main">رفتن به محتوای اصلی</a>
      <JournalFrame reading={!!story}>
        {story ? <ArticleReader story={story} path={path} sections={story.sections} related={relatedStories(story, bundled)}>
          <div className="prose" dangerouslySetInnerHTML={{ __html: story.html }} />
        </ArticleReader> : <JournalArchive entries={entries} path={path} />}
      </JournalFrame>
    </body>
  </html>);
  const dir = new URL("../landing-site" + (story?.href || path), import.meta.url);
  const file = new URL("index.html", dir);
  const output = "<!doctype html>\n" + html.replace(/(<(?:meta|link|script|header|main|nav|article|section|footer|dialog|form|body|div)\b)/g, "\n$1") + "\n";
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== output) throw new Error("Run npm run magazine to update " + file.pathname);
  } else {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, output);
  }
}

render();
entries.forEach(entry => render(entry));
