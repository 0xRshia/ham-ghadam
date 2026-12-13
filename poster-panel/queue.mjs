import { DatabaseSync } from "node:sqlite";

const types = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);
export const limit = 5 * 1024 * 1024;
export const extension = type => types.get(type);
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const conflict = () => new Problem(409, "پوستر یا کاور تغییر کرده است. فهرست را تازه کنید.");
const mediaPath = /^\/api\/media\/[a-f0-9-]{36}$/;

export function createQueue({ filename, app, key, request = fetch }) {
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000");
  // A single transaction archives both files before making a remote write.
  // Completed originals survive future edits, imports and catalogue removals.
  db.exec("CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, original BLOB NOT NULL, original_type TEXT NOT NULL, resized BLOB NOT NULL, resized_type TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, actor TEXT NOT NULL)");
  const remote = async (path, init = {}) => request(app + path, { ...init, signal: AbortSignal.timeout(30000), redirect: "error" });
  const headers = { authorization: "Bearer " + key };
  const endpoint = "/api/jobs/event-posters";
  const active = new Set();
  let cache;
  async function catalog(refresh = false) {
    if (refresh || !cache || cache.until < Date.now()) {
      const promise = remote(endpoint, { headers }).then(async res => {
        if (!res.ok) throw new Problem(502, "فهرست رویدادهای استیج در دسترس نیست.");
        return (await res.json()).posters;
      });
      cache = { promise, until: Date.now() + 30000 };
      promise.catch(() => { if (cache?.promise === promise) cache = null; });
    }
    return cache.promise;
  }
  async function image(path, thumb = false) {
    if (!mediaPath.test(path)) throw conflict();
    const response = await remote(path + (thumb ? "?w=384&v=1" : ""));
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!response.ok || !extension(type)) {
      if (thumb) return image(path);
      throw new Problem(502, "دریافت تصویر از استیج ممکن نشد.");
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > limit) throw new Problem(502, "اندازهٔ تصویر معتبر نیست.");
    return { type, bytes };
  }
  const saved = id => db.prepare("SELECT * FROM jobs WHERE id=?").get(id);
  const status = (id, state) => {
    db.prepare("UPDATE jobs SET status=? WHERE id=?").run(state, id);
    cache = null;
    return { id, status: state };
  };
  async function publish(job) {
    const { id, resized, resized_type: type } = job;
    const form = new FormData();
    form.set("data", JSON.stringify({ id }));
    form.set("card", new Blob([resized], { type }), id + "." + extension(type));
    const res = await remote(endpoint, { method: "POST", headers, body: form });
    if (res.ok && (await res.json()).id === id) return status(id, "published");
    if (res.status === 409 || res.status === 404) {
      // The app could have committed before the connection was lost. Compare
      // the immutable card bytes without overwriting any subsequent owner edit.
      const current = (await catalog(true)).find(item => item.id === id);
      if (current?.card && (await image(current.card)).bytes.equals(resized)) return status(id, "published");
      status(id, "conflict");
      throw conflict();
    }
    if ([400, 413, 415, 422].includes(res.status)) {
      db.prepare("DELETE FROM jobs WHERE id=? AND status='pending'").run(id);
      throw new Problem(res.status, (await res.json().catch(() => null))?.error || "فایل تصویر معتبر نیست.");
    }
    throw new Error("Stage publish failed");
  }
  async function submit(id, upload, actor) {
    if (active.has(id)) throw new Problem(409, "ارسال همین تصویر در حال انجام است.");
    active.add(id);
    try {
      let job = saved(id);
      if (job) {
        if (upload && !upload.bytes.equals(job.resized)) throw conflict();
        if (job.status === "conflict") {
          // Retry only on explicit request, once the operator has reviewed the
          // conflicting cover and cleared it in the site's photo editor.
          const source = (await catalog(true)).find(item => item.id === id);
          if (!source || source.card || source.framed) throw conflict();
          status(id, "pending");
        }
        if (job.status === "published") return { id, status: job.status };
      } else {
        if (!upload) throw new Problem(404, "فایل پیدا نشد.");
        const poster = (await catalog()).find(item => item.id === id);
        if (!poster || poster.card || poster.framed) throw conflict();
        const original = await image(poster.image);
        db.prepare("INSERT INTO jobs VALUES (?,?,?,?,?,?,'pending',?,?)")
          .run(id, JSON.stringify(poster), original.bytes, original.type, upload.bytes, upload.type, Date.now(), actor);
        job = saved(id);
      }
      try { return await publish(job); }
      catch (error) {
        if (error instanceof Problem && error.status < 500) throw error;
        return { id, status: "pending" };
      }
    } finally { active.delete(id); }
  }
  async function list() {
    const resized = db.prepare("SELECT metadata,status,created FROM jobs ORDER BY created DESC").all()
      .map(({ metadata, status, created }) => ({ ...JSON.parse(metadata), status, created }));
    const done = new Set(resized.map(item => item.id));
    let posters;
    try { posters = await catalog(true); }
    catch (error) {
      if (!resized.length) throw error;
      return { main: [], resized, offline: true };
    }
    const current = new Map(posters.map(item => [item.eventId, item]));
    for (const job of resized) {
      const source = current.get(job.eventId);
      job.changed = !!source && source.id !== job.id;
      job.canRetry = job.status === "conflict" && source?.id === job.id && !source.card && !source.framed;
    }
    return { main: posters.filter(item => !item.card && !item.framed && !done.has(item.id)), resized };
  }
  async function file(id, kind) {
    const job = saved(id);
    if (job) {
      if (kind === "resized") {
        if (job.status !== "published") throw new Problem(409, "فایل هنوز تأیید نشده است.");
        return { bytes: job.resized, type: job.resized_type };
      }
      return { bytes: job.original, type: job.original_type };
    }
    const poster = (await catalog()).find(item => item.id === id);
    if (!poster || kind === "resized") throw new Problem(404, "تصویر پیدا نشد.");
    return image(poster.image, kind === "thumb");
  }
  async function retry() {
    for (const { id } of db.prepare("SELECT id FROM jobs WHERE status='pending' ORDER BY created LIMIT 10").all()) {
      try { await submit(id); } catch (error) { console.warn("Poster retry", id, error.status ?? "unavailable"); }
    }
  }
  return { list, file, submit, retry, close: () => db.close() };
}
