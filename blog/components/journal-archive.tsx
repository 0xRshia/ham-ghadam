"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";

export type ArchiveEntry = {
  id: string;
  slug: string;
  href: string;
  title: string;
  excerpt: string;
  author: string;
  category: string;
  topicLabel: string;
  publishedAt: string;
  dateLabel: string;
  readTimeLabel: string;
  coverImage: string;
  coverAlt: string;
  archiveImage: string;
  archiveAlt: string;
  featured: boolean;
  searchText: string;
};

type Props = {
  entries: ArchiveEntry[];
  categories: string[];
  initialQuery: string;
  initialCategory: string;
  emptyMessage: string;
};

function normalizeText(value: string) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replaceAll("ۀ", "ه")
    .replaceAll("ة", "ه")
    .replaceAll("\u200c", " ")
    .replace(/[\u064b-\u065f\u0670]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function buildBlogUrl(query: string, category: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  const qs = params.toString();
  return qs ? `/blog?${qs}` : "/blog";
}

function resolveCategory(raw: string, categories: string[]) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const norm = normalizeText(trimmed);
  return categories.find(item => normalizeText(item) === norm) ?? trimmed;
}

export function JournalArchive({ entries, categories, initialQuery, initialCategory, emptyMessage }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(() => resolveCategory(initialCategory, categories));
  const [statusMessage, setStatusMessage] = useState("");
  const typingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const indexed = useMemo(() => entries.map(entry => {
    const words = normalizeText(entry.searchText);
    return { entry, words, compact: words.replaceAll(" ", "") };
  }), [entries]);

  const featuredEntry = useMemo(
    () => entries.find(entry => entry.featured) ?? entries[0] ?? null,
    [entries],
  );

  const trimmedQuery = query.trim();
  const filtered = Boolean(trimmedQuery || category);

  const visibleEntries = useMemo(() => {
    const terms = normalizeText(trimmedQuery).split(" ").filter(Boolean);
    return indexed.filter(({ entry, words, compact }) => {
      const inCategory = !category || normalizeText(entry.category) === normalizeText(category);
      const inSearch = !trimmedQuery || (terms.length > 0 && terms.every(term => words.includes(term) || compact.includes(term)));
      return filtered ? inCategory && inSearch : entry.id !== featuredEntry?.id;
    }).map(item => item.entry);
  }, [indexed, category, trimmedQuery, filtered, featuredEntry]);

  function syncUrl(nextQuery: string, nextCategory: string, replace = false) {
    const nextHref = buildBlogUrl(nextQuery.trim(), nextCategory);
    if (typeof window !== "undefined") {
      const current = window.location.pathname + window.location.search;
      if (current !== nextHref) {
        if (replace) window.history.replaceState(null, "", nextHref);
        else window.history.pushState(null, "", nextHref);
      }
    }
  }

  function announce(nextQuery: string, nextCategory: string) {
    const tq = nextQuery.trim();
    const isFiltered = Boolean(tq || nextCategory);
    if (!isFiltered) {
      setStatusMessage("همهٔ نوشته‌های مجله نمایش داده شدند.");
      return;
    }
    const terms = normalizeText(tq).split(" ").filter(Boolean);
    const count = indexed.filter(({ entry, words, compact }) => {
      const inCategory = !nextCategory || normalizeText(entry.category) === normalizeText(nextCategory);
      const inSearch = !tq || (terms.length > 0 && terms.every(term => words.includes(term) || compact.includes(term)));
      return inCategory && inSearch;
    }).length;
    setStatusMessage(`${count.toLocaleString("fa-IR")} نوشته پیدا شد.`);
  }

  useEffect(() => {
    function readFromLocation() {
      const params = new URLSearchParams(window.location.search);
      const nextQ = params.get("q") || "";
      const nextCat = resolveCategory(params.get("category") || "", categories);
      setQuery(nextQ);
      setCategory(nextCat);
      typingRef.current = false;
      announce(nextQ, nextCat);
    }
    window.addEventListener("popstate", readFromLocation);
    return () => window.removeEventListener("popstate", readFromLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, indexed]);

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    syncUrl(nextValue, category, typingRef.current);
    typingRef.current = true;
    announce(nextValue, category);
  }

  function handleSelectCategory(nextCategory: string) {
    setCategory(nextCategory);
    typingRef.current = false;
    syncUrl(query, nextCategory, false);
    announce(query, nextCategory);
  }

  function handleReset() {
    setQuery("");
    setCategory("");
    typingRef.current = false;
    syncUrl("", "", false);
    announce("", "");
    inputRef.current?.focus();
  }

  const showFeature = !filtered && featuredEntry !== null;
  const showShelf = filtered || visibleEntries.length > 0 || entries.length === 0;
  const shelfHeading = trimmedQuery ? "نتایج جست‌وجو" : category ? "نوشته‌های این دسته" : "دیگر نوشته‌ها";
  const resultCount = `${visibleEntries.length.toLocaleString("fa-IR")} نوشته`;
  const hasSeparatePoster = Boolean(
    featuredEntry && featuredEntry.archiveImage && featuredEntry.coverImage && featuredEntry.archiveImage !== featuredEntry.coverImage,
  );
  const featureImage = featuredEntry ? (featuredEntry.archiveImage || featuredEntry.coverImage) : "";
  const featureAlt = featuredEntry ? (featuredEntry.archiveAlt || featuredEntry.coverAlt) : "";

  return <>
    <header className="archive-mast">
      <div className="wrap archive-head">
        <div className="archive-name">
          <h1>مجلهٔ <span>هم‌قدم</span></h1>
          <p>گزارش رویدادها و راهنمای تجربه‌های تازه در تهران.</p>
        </div>
        <div className="archive-tools">
          <form
            className="archive-search"
            role="search"
            action="/blog"
            method="get"
            aria-label="جست‌وجو در مجله"
            onSubmit={event => {
              event.preventDefault();
              typingRef.current = false;
              syncUrl(query, category, false);
              announce(query, category);
            }}
          >
            <label className="sr-only" htmlFor="journal-query">جست‌وجو در نوشته‌ها</label>
            <button className="submit-query" type="submit" aria-label="جست‌وجو">
              <span className="app-icon icon-search" aria-hidden="true" />
            </button>
            <input
              ref={inputRef}
              type="search"
              name="q"
              id="journal-query"
              placeholder="جست‌وجو در نوشته‌ها…"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={event => handleQueryChange(event.target.value)}
              onBlur={() => { typingRef.current = false; }}
            />
            {category && <input type="hidden" name="category" value={category} />}
            <button
              className="clear-query"
              type="button"
              aria-label="پاک کردن جست‌وجو"
              hidden={query.length === 0}
              onClick={() => {
                setQuery("");
                typingRef.current = false;
                syncUrl("", category, false);
                announce("", category);
                inputRef.current?.focus();
              }}
            >
              <Icon name="close" className="ico" />
            </button>
          </form>
          {categories.length > 0 && (
            <nav className="archive-topics" aria-label="دسته‌بندی نوشته‌ها">
              <a
                className="archive-topic"
                href={buildBlogUrl(trimmedQuery, "")}
                aria-current={!category ? "true" : undefined}
                onClick={event => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  handleSelectCategory("");
                }}
              >
                همه
              </a>
              {categories.map(item => (
                <a
                  key={item}
                  className="archive-topic"
                  href={buildBlogUrl(trimmedQuery, item)}
                  aria-current={normalizeText(category) === normalizeText(item) ? "true" : undefined}
                  onClick={event => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    handleSelectCategory(item);
                  }}
                >
                  {item}
                </a>
              ))}
            </nav>
          )}
        </div>
      </div>
    </header>

    {showFeature && featuredEntry && (
      <article className="archive-feature" aria-labelledby="feature-title">
        <a
          className="wrap feature-layout"
          href={featuredEntry.href}
          aria-labelledby="feature-title"
          aria-describedby="feature-meta"
        >
          <div className="feature-copy">
            <span className="feature-label">{featuredEntry.topicLabel}</span>
            <h2 id="feature-title">{featuredEntry.title}</h2>
            {featuredEntry.excerpt && <p className="feature-excerpt">{featuredEntry.excerpt}</p>}
            <div className="feature-meta" id="feature-meta">
              <span>{featuredEntry.author}</span>
              <i aria-hidden="true" />
              <time dateTime={featuredEntry.publishedAt}>{featuredEntry.dateLabel}</time>
              <i aria-hidden="true" />
              <span>{featuredEntry.readTimeLabel}</span>
            </div>
            <span className="landing-button primary feature-action">
              خواندن گزارش <Icon name="arrow-left" className="ico" />
            </span>
          </div>
          {featureImage && (
            <figure className="feature-prints">
              <div className="feature-photo">
                <img src={featureImage} width={1440} height={804} alt={featureAlt} fetchPriority="high" />
              </div>
              {hasSeparatePoster && (
                <span className="feature-poster">
                  <img src={featuredEntry.coverImage} width={720} height={1280} alt={featuredEntry.coverAlt} />
                </span>
              )}
            </figure>
          )}
        </a>
      </article>
    )}

    {showShelf && (
      <section className={`wrap archive-shelf${filtered ? " filtered" : ""}`} id="archive-results" aria-labelledby="archive-heading">
        <div className="archive-shelf-head">
          <h2 id="archive-heading">{shelfHeading}</h2>
          {filtered && <span className="archive-count">{resultCount}</span>}
        </div>
        {visibleEntries.length > 0 ? (
          <div className={`landing-stories${visibleEntries.length === 1 ? " single-result" : ""}`}>
            {visibleEntries.map(entry => {
              const cardImage = entry.archiveImage || entry.coverImage;
              return (
                <a
                  key={entry.id}
                  className="story"
                  href={entry.href}
                  aria-labelledby={`card-${entry.slug}`}
                  aria-describedby={`meta-${entry.slug} topic-${entry.slug}`}
                >
                  {cardImage && (
                    <span className="story-cover">
                      <img loading="lazy" decoding="async" src={cardImage} width={800} height={450} alt="" />
                    </span>
                  )}
                  <div className="story-meta" id={`meta-${entry.slug}`}>
                    <time dateTime={entry.publishedAt}>{entry.dateLabel}</time>
                    <i aria-hidden="true" />
                    <span>{entry.readTimeLabel}</span>
                    <i aria-hidden="true" />
                    <span>{entry.author}</span>
                  </div>
                  <h3 id={`card-${entry.slug}`}>{entry.title}</h3>
                  <div className="story-footer">
                    <span className="story-topic" id={`topic-${entry.slug}`}>
                      <Icon name="book" className="ico" />
                      <span>{entry.topicLabel}</span>
                    </span>
                    <span className="story-link">خواندن مطلب</span>
                  </div>
                </a>
              );
            })}
          </div>
        ) : (
          <div className="archive-empty">
            <div>
              <h3>{filtered ? "نوشته‌ای پیدا نشد" : emptyMessage}</h3>
              {filtered && <p>عبارت دیگری جست‌وجو کن یا همهٔ نوشته‌ها را ببین.</p>}
            </div>
            {filtered && (
              <a
                className="landing-button quiet"
                href="/blog"
                onClick={event => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  handleReset();
                }}
              >
                نمایش همهٔ نوشته‌ها
              </a>
            )}
          </div>
        )}
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{statusMessage}</p>
      </section>
    )}
  </>;
}
