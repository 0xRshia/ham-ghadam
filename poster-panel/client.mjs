#!/usr/bin/env node
// Node 22+. Standalone client for https://data.hmghadam.com/posters/
import { link, lstat, mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const token = process.env.POSTER_TOKEN?.trim();
const [command, ...extra] = process.argv.slice(2);
const mime = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const limit = 5 * 1024 * 1024;
const imageName = /^([a-f0-9]{24})\.(jpg|jpeg|png|webp)$/;
const metadata = ({ id, eventId, externalId, title, city, date }) =>
  JSON.stringify({ id, eventId, externalId, title, city, date }, null, 2) + "\n";

async function request(path, body, type) {
  const res = await fetch("https://data.hmghadam.com/posters/api/" + path, {
    method: body ? "PUT" : "GET", body, credentials: "omit", redirect: "error",
    headers: { Authorization: "Bearer " + token, ...(type && { "Content-Type": type }) },
    signal: AbortSignal.timeout(75000),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(`HTTP ${res.status} ${error || ""}`);
  }
  return res;
}

// Do not leave a truncated poster under its final name or overwrite local work.
async function save(path, contents) {
  const partial = path + "." + randomUUID() + ".part";
  await writeFile(partial, contents, { flag: "wx", mode: 0o600 });
  try { await link(partial, path); }
  finally { await unlink(partial); }
}
async function directory(name) {
  await mkdir(name, { recursive: true, mode: 0o700 });
  if (!(await lstat(name)).isDirectory()) throw new Error(`${name} must be a local directory`);
  return new Set(await readdir(name));
}
function checkSize(size) {
  if (!size || size > limit) throw new Error("Image size must be 1 byte to 5 MiB");
}
function imageFiles(files, id) {
  return Object.keys(mime).map(ext => id + "." + ext).filter(name => files.has(name));
}

async function run() {
  if (!["pull", "push"].includes(command) || extra.length) throw new Error("Usage: node client.mjs pull | push");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new Error("Set POSTER_TOKEN from the poster panel");
  const jobs = await (await request("jobs")).json();
  if (jobs.offline) throw new Error("Catalogue offline. No local files moved. Please retry later.");
  if (!Array.isArray(jobs.main) || !Array.isArray(jobs.resized)) throw new Error("Invalid job list");
  const remote = new Map();
  for (const job of [...jobs.main, ...jobs.resized]) {
    if (typeof job.id !== "string" || !/^[a-f0-9]{24}$/.test(job.id) || remote.has(job.id))
      throw new Error("Invalid or duplicate poster ID");
    remote.set(job.id, job);
  }
  const main = await directory("Main");
  const resized = await directory("Resized");
  const done = await directory("Done");
  const ids = command === "pull" ? jobs.main.map(job => job.id)
    : new Set([...resized].map(name => imageName.exec(name)?.[1]).filter(Boolean));
  let completed = 0, skipped = 0, errors = 0;
  if (command === "push" && [...resized].some(name => /\.(jpg|jpeg|png|webp)$/i.test(name) && !imageName.test(name))) {
    console.error("Ignored incorrectly named images. Expected 24 lowercase hex characters and a lowercase extension.");
    errors++;
  }
  for (const id of ids) {
    try {
      const originals = imageFiles(main, id);
      const meta = id + ".json";
      if ((done.has(meta) && !originals.length) || imageFiles(done, id).length) { skipped++; continue; }
      const job = remote.get(id);
      if (!job || job.status === "conflict") throw new Error("Original changed or unavailable. Check the panel.");
      const outputs = imageFiles(resized, id);
      if (command === "pull") {
        if (!main.has(meta)) await save("Main/" + meta, metadata(job));
        if (originals.length || outputs.length) { skipped++; continue; }
        const response = await request(id + "/original");
        const type = response.headers.get("content-type")?.split(";")[0].trim();
        const ext = Object.keys(mime).find(ext => mime[ext] === type);
        if (!ext) throw new Error("Unexpected image format");
        const bytes = Buffer.from(await response.arrayBuffer());
        checkSize(bytes.length);
        await save(`Main/${id}.${ext}`, bytes);
      } else {
        if (outputs.length !== 1 || originals.length > 1) throw new Error("Keep a single image per ID in each folder");
        for (const name of [...originals, ...(main.has(meta) ? [meta] : [])]) {
          if (!(await lstat("Main/" + name)).isFile()) throw new Error("Expected regular files in Main");
        }
        const output = "Resized/" + outputs[0];
        const stat = await lstat(output);
        if (!stat.isFile()) throw new Error("Expected a regular file");
        checkSize(stat.size);
        const bytes = await readFile(output);
        checkSize(bytes.length);
        if (job.status === "published") {
          // Resolve an earlier HTTP 202 or lost response without writing again.
          const remoteBytes = await (await request(id + "/resized")).arrayBuffer();
          if (!bytes.equals(Buffer.from(remoteBytes))) throw new Error("Another image was published. Check the panel.");
        } else {
          const response = await request(id + "/resized", bytes, mime[outputs[0].split(".")[1]]);
          const result = await response.json();
          if (result.id !== id) throw new Error("Incorrect response ID");
          if (response.status === 202 && result.status === "pending") throw new Error("Pending publication. Retry push later.");
          if (response.status !== 200 || result.status !== "published") throw new Error("Publication unconfirmed");
        }
        if (!done.has(meta)) {
          if (main.has(meta)) await rename("Main/" + meta, "Done/" + meta);
          else await save("Done/" + meta, metadata(job));
        }
        if (originals.length) await rename("Main/" + originals[0], "Done/" + originals[0]);
      }
      completed++;
      console.log(command, id);
    } catch (error) {
      console.error(id, error.message.replaceAll(token, "[redacted]"));
      errors++;
    }
  }
  console.log({ completed, skipped, errors });
  if (errors) process.exitCode = 1;
}

run().catch(error => {
  console.error(token ? error.message.replaceAll(token, "[redacted]") : error.message);
  process.exitCode = 1;
});
