import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../landing-site/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const pages = ["index.html", ...globSync("magazine/**/index.html", { cwd: root })];

test("the landing head links the homepage, website and publisher in JSON-LD", () => {
  const head = read("index.html").match(/<head>(.*?)<\/head>/s)?.[1] ?? "";
  const scripts = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
  assert.equal(scripts.length, 1);
  const schema = JSON.parse(scripts[0][1]);
  assert.equal(schema["@context"], "https://schema.org");
  const graph: Record<string, unknown>[] = schema["@graph"];
  const nodes = new Map(graph.map(node => [node["@type"], node]));
  assert.equal(nodes.size, graph.length);
  const url = "https://hmghadam.app/";
  for (const type of ["Organization", "WebSite", "WebPage"]) {
    assert.equal(nodes.get(type)?.url, url);
    assert.equal(nodes.get(type)?.["@id"], url + "#" + type.toLowerCase());
  }
  assert.deepEqual(nodes.get("WebSite")?.publisher, { "@id": url + "#organization" });
  assert.deepEqual(nodes.get("WebPage")?.isPartOf, { "@id": url + "#website" });
  assert.deepEqual(nodes.get("WebPage")?.about, { "@id": url + "#organization" });
});

test("the landing and web app use the same filter sheet", () => {
  // Nginx serves the two trees on different hosts, and releases reject symlinks.
  for (const file of ["filters.js", "filters.css"])
    assert.equal(read("hamghadam-landing/v13/" + file), read("webapp-v16/" + file), "Copy webapp-v16/" + file + " to the landing");
});

test("every bundled asset on the public pages exists", () => {
  for (const page of pages) {
    const html = read(page);
    for (const [, path] of html.matchAll(/(?:href|src)="(\/hamghadam-landing\/[^"?#]+)/g))
      if (path !== "/hamghadam-landing/events.json") assert.ok(existsSync(root + path.slice(1)), page + " needs " + path);
  }
  for (const file of ["home.css", "landing.css", "journal-covers.css", "journal-index.css", "article.css"])
    for (const [, path] of read("hamghadam-landing/v13/" + file).matchAll(/url\(['"]?((?:assets|weekend)\/[^'")]+)/g))
      assert.ok(existsSync(root + "hamghadam-landing/v13/" + path), file + " needs " + path);
});

test("public pages only link to sections that exist on the homepage", () => {
  const home = read("index.html");
  const ids = new Set([...home.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]).concat("area"));
  assert.equal([...home.matchAll(/ id="([^"]+)"/g)].length, new Set([...home.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])).size);
  for (const [, id] of home.matchAll(/href="#([^"]+)"/g))
    if (!id.startsWith("i-")) assert.ok(ids.has(id), "Homepage links to missing #" + id);
  for (const page of pages)
    for (const [, id] of read(page).matchAll(/href="\/(?:\?[^"#]*)?#([^"]+)"/g)) assert.ok(ids.has(id), page + " links to missing #" + id);
});


test("magazine indexes are newest first and every static story has working anchors and recommendations", () => {
  const archive = read("magazine/index.html");
  const stories = [...archive.matchAll(/data-post="([^"]+)" data-category="([^"]+)" data-date="([^"]+)"/g)];
  const dates = stories.map(story => Date.parse(story[3]));
  assert.equal(stories.length, 5);
  assert.deepEqual(dates, dates.toSorted((a, b) => b - a));
  for (const [, slug, category] of stories) {
    const url = `/magazine/${slug}/`;
    const article = read(url.slice(1) + "index.html");
    assert.ok(archive.includes(`href="${url}"`));
    assert.ok(article.includes(`rel="canonical" href="https://hmghadam.app${url}"`));
    const anchors = [...article.matchAll(/<h2 id="([^"]+)" tabindex="-1">/g)].map(match => match[1]);
    assert.ok(anchors.length > 0);
    assert.equal(new Set(anchors).size, anchors.length);
    for (const id of anchors) assert.ok(article.includes(`href="#${id}"`));
    const related = [...article.matchAll(/data-post="([^"]+)" data-category="([^"]+)"/g)];
    assert.equal(related.length, 3);
    assert.ok(!related.some(item => item[1] === slug));
    if (stories.some(item => item[1] !== slug && item[2] === category))
      assert.equal(related[0][2], category);
  }
});
