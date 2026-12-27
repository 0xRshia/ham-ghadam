(() => {
  "use strict";

  // Keep the bundled editorial cards readable while loading and offline.
  const feature = document.getElementById("archive-feature");
  const row = document.querySelector("#archive-stories, #stories");
  if (!row) return;
  const originals = new Map(Array.from(row.querySelectorAll("[data-post]"), card => [card.dataset.post, card]));
  const topics = new Map(Array.from(document.querySelectorAll("[data-topic]"), tag => [tag.textContent, tag]));
  const template = row.querySelector(".issue");
  const fallback = "/hamghadam-landing/v13/assets/guide-tehran.webp";

  function artwork(post) {
    const illustration = originals.get(post.slug)?.querySelector(".artwork");
    if (illustration) return illustration.cloneNode(true);
    const frame = document.createElement("span");
    frame.className = "artwork magazine-photo";
    const image = new Image();
    image.decoding = "async";
    image.loading = "lazy";
    image.addEventListener("error", () => {
      image.src = fallback;
      image.alt = "";
    }, { once: true });
    image.src = post.coverImage || fallback;
    image.alt = post.coverImage ? post.coverAlt : "";
    frame.append(image);
    return frame;
  }

  function identify(container, post) {
    container.dataset.post = post.slug;
    const save = container.querySelector("[data-save-story]");
    if (save) {
      save.dataset.saveStory = post.slug;
      save.dataset.storyTitle = post.title;
    }
  }

  function makeCard(post) {
    const card = template.cloneNode(true);
    identify(card, post);
    const category = post.category || originals.get(post.slug)?.dataset.category || "مجلهٔ هم‌قدم";
    const label = category === "ایونت" ? "گزارش رویداد" : category;
    const topic = topics.get(label);
    card.dataset.category = topic?.dataset.topic || category;
    card.dataset.search = [post.slug, post.title, post.author, category, label, post.excerpt, post.coverAlt, post.searchTerms].join(" ");
    const link = card.querySelector("a");
    link.href = post.href;
    const title = card.querySelector("h3");
    title.id = "story-" + post.slug;
    title.textContent = post.title;
    link.setAttribute("aria-labelledby", title.id);
    card.querySelector(".issue-info span:first-child").textContent = label;
    card.querySelector(".issue-info span:last-child").textContent = post.minutes.toLocaleString("fa-IR") + " دقیقه";
    card.querySelector(".issue-cover").replaceChildren(artwork(post));
    const author = card.querySelector(".issue-author span");
    if (author) author.textContent = post.author || "هم‌قدم";
    if (feature && !topic) {
      const tag = document.createElement("a");
      tag.className = "archive-topic";
      tag.dataset.topic = category;
      tag.textContent = label;
      topics.set(label, tag);
      document.querySelector(".archive-topics").append(tag);
    }
    return card;
  }

  function showLead(post) {
    identify(feature, post);
    feature.classList.add("cms-lead");
    feature.querySelectorAll("a").forEach(link => { link.href = post.href; });
    const headline = feature.querySelector(".issue-headline a");
    headline.replaceChildren(headline.querySelector(".ink-rays"), post.title);
    feature.querySelector(".lead-print").setAttribute("aria-label", post.title);
    feature.querySelector(".deck").textContent = post.excerpt || post.author;
    feature.querySelector(".read").textContent = "خواندن مطلب";
    const duration = feature.querySelector(".duration");
    duration.replaceChildren(duration.querySelector("svg"), post.minutes.toLocaleString("fa-IR") + " دقیقه");
    const art = artwork(post);
    art.querySelector("img").loading = "eager";
    feature.querySelector(".parcel").classList.toggle("art-letter", art.matches(".letter, .stage"));
    feature.querySelector(".print-mount").replaceChildren(art);
  }

  async function update() {
    const response = await fetch(feature ? "/api/magazine" : "/api/magazine?view=home", {
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Magazine unavailable");
    const { posts } = await response.json();
    if (!posts.length) return;
    const cards = posts.map(makeCard);
    const live = new Set(posts.map(post => post.slug));
    for (const [slug, card] of originals) {
      if (!live.has(slug)) cards.push(card);
    }
    if (feature) showLead(posts[0]);
    row.replaceChildren(...cards);
    document.dispatchEvent(new Event("journalfeed"));
  }

  update().catch(() => {
    const link = document.createElement("a");
    link.className = "text-btn";
    link.href = "/blog";
    link.textContent = "تازه‌ترین نوشته‌ها در وبلاگ";
    row.after(link);
  });
})();
