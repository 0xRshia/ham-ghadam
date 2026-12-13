import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "poster-client-"));
const script = fileURLToPath(new URL("../poster-panel/client.mjs", import.meta.url));
const id = "a".repeat(24);
const token = "5".repeat(64);
const original = "Main/" + id + ".jpg";
const resized = "Resized/" + id + ".webp";
const exists = name => fs.existsSync(path.join(root, name));
const write = (name, data) => fs.writeFileSync(path.join(root, name), data);
const read = name => fs.readFileSync(path.join(root, name), "utf8");
function run(command, mode, expected = 0) {
  const child = spawnSync(process.execPath, ["--import", "./mock.mjs", script, command], {
    cwd: root, env: { POSTER_TOKEN: token, mode }, encoding: "utf8", timeout: 10000,
  });
  assert.ifError(child.error);
  assert.equal(child.status, expected, child.stderr);
  assert.ok(!child.stderr.includes(token));
  assert.ok(!child.stdout.includes(token));
}

try {
  write("mock.mjs", `
    import assert from "node:assert/strict";
    import { appendFileSync } from "node:fs";
    const { mode } = process.env;
    const job = { id: "a".repeat(24), title: "آزمون", city: "تهران", eventId: "event", externalId: "source", date: "today" };
    globalThis.fetch = async (url, init) => {
      const prefix = "https://data.hmghadam.com/posters/api/";
      assert.ok(url.startsWith(prefix));
      assert.equal(init.redirect, "error");
      assert.equal(init.credentials, "omit");
      assert.equal(init.headers.Authorization, "Bearer " + process.env.POSTER_TOKEN);
      assert.ok(!init.headers.Cookie);
      const route = url.slice(prefix.length);
      if (route === "jobs") {
        if (mode === "invalid") return Response.json({main:[{id:"../hack"}],resized:[]});
        if (mode === "offline") return Response.json({ main:[],resized:[],offline:true });
        if (["published","different","conflict"].includes(mode))
          return Response.json({ main:[], resized:[{...job, status:mode === "conflict" ? mode : "published"}] });
        return Response.json({main:[job], resized:[]});
      }
      appendFileSync("transfers", init.method + " " + route + "\\n");
      if (route === job.id + "/original")
        return new Response("original", { headers: {"Content-Type":"image/jpeg; charset=binary"} });
      assert.equal(route,job.id + "/resized");
      if (init.method === "GET") return new Response(mode === "different" ? "other" : "edited");
      assert.equal(init.method, "PUT");
      assert.equal(init.headers["Content-Type"], "image/webp");
      assert.equal(init.body.toString(), "edited");
      if (mode === "error") return Response.json({error:"Denied"},{status:403});
      if (mode === "pending") return Response.json({ id:job.id, status:"pending" }, { status:202 });
      return Response.json({ id: mode === "wrong" ? "unknown" : job.id, status:"published" });
    };
  `);
  run("pull", "invalid", 1);
  run("pull", "offline", 1);
  run("pull", "initial");
  assert.equal(read(original), "original");
  assert.equal(JSON.parse(read("Main/" + id + ".json")).eventId, "event");
  run("pull", "again");
  assert.equal(read("transfers").trim().split("\n").length, 1);
  write(resized, Buffer.alloc(5 * 1024 * 1024 + 1));
  run("push", "large", 1);
  assert.equal(read("transfers").trim().split("\n").length, 1);
  write(resized, "edited");
  for (const mode of ["pending","wrong","offline","conflict","error","different"]) {
    run("push", mode, 1);
    assert.ok(exists(original) && !exists("Done/" + id + ".jpg"));
  }
  run("push", "published");
  assert.equal(read("Done/" + id + ".jpg"), "original");
  assert.equal(read(resized), "edited");
  assert.ok(!exists(original));
  const previous = read("transfers");
  run("push", "published");
  run("pull", "again");
  assert.equal(read("transfers"), previous);
  fs.rmSync(path.join(root, "Done"), { recursive: true });
  run("push", "initial");
  assert.equal(JSON.parse(read("Done/" + id + ".json")).externalId, "source");
  console.log("PASS standalone poster pull, authentication, metadata, size, retries, conflicts, confirmed archive and idempotent push");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
