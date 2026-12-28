import { assets, type Story } from "../lib/magazine";
import { Icon } from "./icon";
import { matchesStory, normalizeText } from "../landing-site/hamghadam-landing/v13/journal-index.js";

export function SaveStory({ story }: { story: Story }) {
  return <button type="button" className="bare journal-save" data-save-story={story.slug}
    data-story-title={story.title} aria-pressed="false" aria-label={`ذخیرهٔ ${story.title}`} hidden>
    <Icon name="bookmark" />
  </button>;
}

export function Cover({ story, hero = false }: { story: Story; hero?: boolean }) {
  return <span className="issue-cover"><span className={`artwork ${story.art}`}>
    <img src={story.coverImage} alt={story.coverAlt} loading={hero ? "eager" : "lazy"} fetchPriority={hero ? "high" : undefined} decoding="async" />
    {story.art === "letter" && <span className="letter-text" aria-hidden="true">تو هم<br />بیا!
      <svg viewBox="0 0 140 65"><path d="M8 9Q55 1 126 14Q68 9 14 14Z" fill="#ff752d" /><path d="M72 56C30 38 61 15 71 34C83 15 107 35 72 56Z" fill="#f66022" /></svg>
    </span>}
    {story.art === "stage" && <img className="hung" loading={hero ? "eager" : "lazy"} alt="" src={`${assets}/assets/journal-mansha-poster.webp`} />}
  </span></span>;
}

export function StoryCard({ story, query = "", category = "" }: { story: Story; query?: string; category?: string }) {
  const words = [story.slug, story.title, story.category, story.excerpt, story.author, story.coverAlt, story.searchTerms].join(" ");
  return <article className="issue" data-post={story.slug} data-category={story.category} data-date={story.publishedAt}
    data-search={story.searchTerms !== undefined ? words : undefined} hidden={!matchesStory(normalizeText(words), query, story.category, category)}>
    <a href={story.href} aria-labelledby={`story-${story.slug}`}>
      <Cover story={story} />
      <span className="issue-info"><span>{story.category}</span><i /><span>{story.minutes.toLocaleString("fa-IR")} دقیقه</span></span>
      <h3 id={`story-${story.slug}`}>{story.title}</h3>
      <span className="issue-foot"><span className="issue-author"><Icon name="user" /><span>{story.author}</span></span>
        <span className="read-more" aria-hidden="true">مطالعه</span></span>
    </a>
    <SaveStory story={story} />
  </article>;
}

export function JournalArchive({ entries, query = "", category = "", path }: {
  entries: Story[]; query?: string; category?: string; path: string;
}) {
  const categories = [...new Set(["راهنمای تجربه", "گزارش رویداد", "دربارهٔ هم‌قدم", ...entries.map(entry => entry.category)])];
  return <section className="wrap archive-shelf" aria-labelledby="archive-heading">
    <div className="archive-tools" id="archive-tools">
      <h1 id="archive-heading">مجلهٔ <span>هم‌قدم</span></h1>
      <form className="input archive-search" role="search" action={path} method="get" aria-label="جست‌وجو در مجله">
        <button type="submit" aria-label="جست‌وجو"><Icon name="search" /></button>
        <input type="search" name="q" id="journal-query" placeholder="جست‌وجو در مجله" aria-label="جست‌وجو در مجله"
          defaultValue={query} maxLength={200} enterKeyHint="search" autoComplete="off" />
        <input type="hidden" name="category" value={category} />
        <button className="clear-query" type="button" aria-label="پاک کردن جست‌وجو" hidden><Icon name="close" /></button>
      </form>
      <nav className="archive-topics" aria-label="دسته‌بندی نوشته‌ها">
        {["", ...categories].map(topic => {
          const params = new URLSearchParams();
          if (query) params.set("q", query);
          if (topic) params.set("category", topic);
          return <a className="archive-topic" key={topic} data-topic={topic} href={path + (params.size ? "?" + params : "")}
            aria-current={topic === category ? "true" : undefined}>{topic || "همه"}</a>;
        })}
      </nav>
      <a className="library-toggle saved-filter" href={path + "?saved=1"} aria-label="ذخیره‌شده‌ها" hidden>
        <Icon name="bookmark" /><span>ذخیره‌شده‌ها</span>
      </a>
    </div>
    <div className="press-grid" id="archive-stories">
      {entries.map(story => <StoryCard story={story} query={query} category={category} key={story.slug} />)}
    </div>
    <div className="archive-empty" id="archive-empty" hidden>
      <img src={`${assets}/weekend/WebP/small/15-bookmark.webp`} width={126} loading="lazy" alt="" />
      <h2>نوشته‌ای پیدا نشد</h2><p>با یه کلمهٔ دیگه امتحان کن.</p>
      <a className="read-more" id="reset-archive" href={path}>دیدن همهٔ نوشته‌ها</a>
    </div>
    <p className="sr" role="status" id="archive-status" aria-live="polite" aria-atomic="true" />
  </section>;
}
