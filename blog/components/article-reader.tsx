import type { ReactNode } from "react";
import { assets, type Story } from "../lib/magazine";
import { Cover, SaveStory, StoryCard } from "./journal-archive";
import { Icon } from "./icon";

type Props = {
  story: Story;
  related: Story[];
  sections: { id: string; label: string }[];
  children: ReactNode;
  path: string;
};

export function ArticleReader({ story, related, sections, children, path }: Props) {
  const [prompt, href, action] = story.event || ["تجربهٔ بعدی رو انتخاب کن", "/#experiences", "دیدن رویدادها"];
  const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" });
  return <>
    <article aria-labelledby="article-title" data-article={story.slug} data-category={story.category}>
      <header className="wrap lead-layout">
        <nav className="article-path" aria-label="مسیر مقاله">
          <a href={path}>مجلهٔ هم‌قدم</a><Icon name="chevron-left" />
          <a href={`${path}?category=${encodeURIComponent(story.category)}`}>{story.category}</a>
        </nav>
        <div className="lead-copy">
          <h1 id="article-title">{story.title}</h1>
          {story.excerpt && <p className="deck">{story.excerpt}</p>}
          <div className="article-meta">
            <span>{story.author}</span><i /><time dateTime={story.publishedAt}>{date.format(new Date(story.publishedAt))}</time><i />
            <span className="duration"><Icon name="clock" />{story.minutes.toLocaleString("fa-IR")} دقیقه مطالعه</span>
          </div>
          <div className="article-actions">
            <SaveStory story={story} />
            <button className="bare share-article" type="button" aria-label="اشتراک‌گذاری مقاله" hidden><Icon name="share" /></button>
            <div className="text-size" role="group" aria-label="اندازهٔ متن" hidden>
              <button type="button" data-size="1" aria-label="بزرگ‌تر کردن متن"><Icon name="plus" /></button>
              <button type="button" data-size="0" aria-label="اندازهٔ پیش‌فرض متن">الف</button>
              <button type="button" data-size="-1" aria-label="کوچک‌تر کردن متن"><Icon name="minus" /></button>
            </div>
          </div>
        </div>
        <Cover story={story} hero />
      </header>
      <div className="wrap reading-layout">
        {sections.length > 0 && <aside className="reading-rail">
          <details className="reading-index" id="reading-index">
            <summary>توی این مطلب<Icon name="chevron-left" className="index-chevron" /></summary>
            <nav aria-label="فهرست بخش‌های مقاله"><ul>
              {sections.map(({ id, label }) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
            </ul></nav>
          </details>
        </aside>}
        <div className="reading-column">
          <div className="reader-body" id="article-text">{children}</div>
          <section className="try-next" aria-label="پیشنهاد هم‌قدم">
            <div><h2>{prompt}</h2><a className="button" href={href}>{action}</a></div>
            <img loading="lazy" decoding="async" src={`${assets}/assets/leap.webp`} alt="" />
          </section>
        </div>
      </div>
    </article>
    <section className="wrap next-reading" aria-labelledby="next-title">
      <div className="shelf-head">
        <h2 id="next-title">این‌ها رو هم بخون</h2>
        <a className="text-btn" href={path}>همهٔ نوشته‌ها <Icon name="chevron-left" /></a>
      </div>
      <div className="press-grid" id="related-stories">
        {related.map(item => <StoryCard key={item.slug} story={item} />)}
      </div>
    </section>
  </>;
}
