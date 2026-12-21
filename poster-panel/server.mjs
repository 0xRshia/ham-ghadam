import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createQueue, extension, limit, Problem } from "./queue.mjs";

const assets = new Map([
  ["", ["index.html", "text/html; charset=utf-8"]],
  ["panel.css", ["panel.css", "text/css; charset=utf-8"]],
  ["panel.js", ["panel.js", "text/javascript; charset=utf-8"]],
  ["client.mjs", ["client.mjs", "application/octet-stream"]],
]);
async function upload(req) {
  const type = req.headers["content-type"]?.split(";")[0];
  if (!extension(type)) throw new Problem(415, "تنها فایل JPG ،PNG و WebP پذیرفته می‌شود.");
  if (Number(req.headers["content-length"]) > limit) throw new Problem(413, "حداکثر حجم فایل ۵ مگابایت است.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Problem(413, "حداکثر حجم فایل ۵ مگابایت است.");
    chunks.push(chunk);
  }
  if (!size) throw new Problem(400, "فایل خالی است.");
  return { bytes: Buffer.concat(chunks), type };
}

export function createPanel({ queue, origin, viewer, request = fetch }) {
  const tokens = new Map();
  async function handle(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
    const path = new URL(req.url, origin).pathname;
    const send = (code, payload, type = "application/json; charset=utf-8") => {
      res.writeHead(code, { "Content-Type": type });
      res.end(type.startsWith("application/json") ? JSON.stringify(payload) : payload);
    };
    if (!path.startsWith("/posters/")) return send(404, {});
    const route = path.slice("/posters/".length);
    const browser = !req.headers.authorization;
    const auth = req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
    const token = tokens.get(auth);
    const cookie = browser ? req.headers.cookie?.match(/(?:^|;\s*)hg_crawler_session=[0-9a-f]{64}(?=;|$)/)?.[0].replace(/^;\s*/, "") :
      token && token.expires > Date.now() ? token.cookie : null;
    const session = cookie && await request(viewer + "/api/admin/session", {
      headers: { cookie }, redirect: "error", signal: AbortSignal.timeout(5000),
    }).then(response => response.ok ? response.json() : null);
    if (!session?.authenticated || !session.user?.active) {
      if (!route && browser) {
        res.writeHead(302, { Location: "/login?next=%2Fposters%2F" });
        return res.end();
      }
      return send(401, { error: "دوباره وارد پنل شوید." });
    }
    if (session.user.role !== "admin") return send(403, { error: "فقط مدیر پنل به پوسترها دسترسی دارد." });
    if (req.method !== "GET" && browser && (req.headers.origin !== origin || req.headers["x-requested-with"] !== "poster-panel"))
      return send(403, { error: "مبدأ درخواست معتبر نیست." });
    if (req.method === "GET" && assets.has(route)) {
      const [file, type] = assets.get(route);
      return send(200, await readFile(new URL(file, import.meta.url)), type);
    }
    if (req.method === "POST" && route === "api/token" && browser) {
      // The short-lived client key is scoped to posters and rechecked against
      // the original login on every request. Logout revokes it immediately.
      for (const [key, item] of tokens) if (item.expires <= Date.now() || item.cookie === cookie) tokens.delete(key);
      const key = randomBytes(32).toString("hex");
      const expires = Date.now() + 4 * 3600000;
      tokens.set(key, { cookie, expires });
      return send(200, { token: key, expires });
    }
    if (route === "api/jobs" && req.method === "GET") return send(200, await queue.list());
    const match = route.match(/^api\/([a-f0-9]{24})\/(original|thumb|resized|retry)$/);
    if (!match) return send(404, {});
    const [, id, kind] = match;
    if (req.method === "GET" && kind !== "retry") {
      const { bytes, type } = await queue.file(id, kind);
      if (kind !== "thumb" && new URL(req.url, origin).searchParams.has("download"))
        res.setHeader("Content-Disposition", 'attachment; filename="' + id + "." + extension(type) + '"');
      return send(200, bytes, type);
    }
    if ((kind === "resized" && req.method === "PUT") || (kind === "retry" && req.method === "POST")) {
      const result = await queue.submit(id, kind === "retry" ? null : await upload(req), session.user.id);
      return send(result.status === "pending" ? 202 : 200, result);
    }
    return send(405, {});
  }
  return createServer((req, res) => {
    handle(req, res).catch(error => {
      if (res.headersSent) return res.end();
      const known = error instanceof Problem;
      if (!known) console.error("Poster request failed", error.name, error.code);
      res.writeHead(known ? error.status : 503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: known ? error.message : "ارتباط با سرویس برقرار نشد. دوباره تلاش کنید." }));
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const key = process.env.POSTER_KEY;
  if (!/^[a-f0-9]{64}$/.test(key ?? "")) throw new Error("POSTER_KEY is required");
  const queue = createQueue({ filename: "/queue/posters.sqlite", app: "http://127.0.0.1:3100", key });
  const server = createPanel({ queue, origin: "https://data.hmghadam.com", viewer: "http://127.0.0.1:4318" });
  server.listen(4320, "127.0.0.1");
  async function retry() {
    try { await queue.retry(); } finally { setTimeout(retry, 120000).unref(); }
  }
  void retry();
}
