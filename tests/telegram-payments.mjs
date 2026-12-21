import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { nodeSourceModules } from "./node-source-module.mjs";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "wallet-telegram-"));
const origin = "https://wallet.example.test";
const operator = 10005;
const payer = 10007;
const other = 10009;
const account = "a".repeat(64);
const settings = {
  TELEGRAM_BOT_TOKEN: "123456:" + "a".repeat(35),
  TELEGRAM_BOT_USERNAME: "Wallet_test_bot",
  TELEGRAM_WEBHOOK_SECRET: "w".repeat(50),
  TELEGRAM_PAYMENT_CARD: "4" + "1".repeat(15), // synthetic test card
  TELEGRAM_PAYMENT_HOLDER: "حساب آزمایشی",
  TELEGRAM_OPERATOR_ID: String(operator),
  TELEGRAM_OPERATOR_PHONE: "09990000099",
};
for (const key of [...Object.keys(settings), "ZARINPAL_MERCHANT_ID"]) delete process.env[key];
Object.assign(process.env, {
  APP_ORIGIN: origin, DATABASE_PATH: path.join(directory, "bot.sqlite"), TEMP_LOGIN_ENABLED: "false",
});
const load = nodeSourceModules(path.join(directory, "modules"));
const db = new DatabaseSync(process.env.DATABASE_PATH);
const calls = [];
let failedMethod;
let botName = settings.TELEGRAM_BOT_USERNAME;
let webhookURL = origin + "/api/telegram/webhook";
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  assert.ok(String(url).startsWith(`https://api.telegram.org/bot${settings.TELEGRAM_BOT_TOKEN}/`));
  const method = url.split("/").pop();
  const params = JSON.parse(init.body);
  if (method === "getMe") return Response.json({ ok: true, result: { username: botName } });
  if (method === "getWebhookInfo") return Response.json({ ok: true, result: { url: webhookURL } });
  if (method === failedMethod) return Response.json({ ok: false }, { status: 500 });
  const id = calls.length + 100;
  calls.push({ method, params, id });
  return Response.json({ ok: true, result: { message_id: id } });
};

try {
  db.exec("PRAGMA foreign_keys=ON");
  const { entries } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  for (const { tag } of entries) db.exec(fs.readFileSync(`drizzle/${tag}.sql`, "utf8"));
  const { hash } = await load("lib/server.ts");
  const { telegramConfig } = await load("lib/telegram-config.ts");
  const wallet = await load("app/api/wallet/route.ts");
  const topUp = await load("app/api/wallet/telegram/route.ts");
  const webhook = await load("app/api/telegram/webhook/route.ts");
  db.prepare("INSERT INTO users(id,phone,name,created_at) VALUES('alice','09990000001','',0),('operator',?,'',0)").run(settings.TELEGRAM_OPERATOR_PHONE);
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'alice',?),(?,'operator',?)")
    .run(await hash(account), Date.now() + 3600000, await hash("b".repeat(64)), Date.now() + 3600000);
  const state = id => db.prepare("SELECT * FROM telegram_top_ups WHERE id=?").get(id);
  const balance = () => db.prepare("SELECT balance FROM wallets WHERE user_id='alice'").get()?.balance || 0;
  const getWallet = async () => (await wallet.GET(new Request(origin + "/api/wallet", { headers: { Cookie: `hg_session=${account}` } }))).json();
  async function request(handler, route, data, headers, expected) {
    const response = await handler(new Request(origin + route, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(data),
    }));
    const value = await response.json();
    assert.equal(response.status, expected, `${route} \n${JSON.stringify(value)}`);
    return value;
  }
  const create = (amount, expected = 201, token = account, source = origin) =>
    request(topUp.POST, "/api/wallet/telegram", { amount, user_id: "operator" }, { Origin: source, Cookie: `hg_session=${token}` }, expected);
  let serial = 101;
  const push = (data, expected = 200, secret = settings.TELEGRAM_WEBHOOK_SECRET) =>
    request(webhook.POST, "/api/telegram/webhook", { update_id: serial++, ...data }, { "X-Telegram-Bot-Api-Secret-Token": secret }, expected);
  const chat = id => ({ chat: { id, type: "private" }, from: { id, is_bot: false } });
  const message = (id, text, reply, overrides = {}) => ({ message: { ...chat(id), text, reply_to_message: reply ? { message_id: reply } : undefined, ...overrides } });
  const token = item => new URL(item.url).searchParams.get("start");
  const start = (item, user = payer) => push(message(user, `/start ${token(item)}`));
  const callback = (item, user = payer) => ({
    callback_query: { id: "callback", from: { id: user }, message: { chat: chat(user).chat }, data: `receipt:${item.id}` },
  });
  const photo = (prompt, user = payer, file = "file" + prompt) =>
    message(user, undefined, prompt, { photo: [{ file_id: "low", file_unique_id: "small" }, { file_id: "full-" + file, file_unique_id: file }] });
  const review = (reply, text = "/approve 50000 123456", user = operator) => message(user, text, reply);
  function allowNextRequest() {
    db.exec("DELETE FROM rate_limits");
  }
  async function bound() {
    allowNextRequest();
    const item = await create(5000);
    await start(item);
    await push(callback(item));
    return state(item.id);
  }

  assert.equal((await getWallet()).telegramAvailable, false);
  await create(5000, 503);
  await push({}, 503);
  Object.assign(process.env, settings);
  for (const key of Object.keys(settings)) assert.equal(telegramConfig({ ...process.env, [key]: "" }), null);
  assert.equal(telegramConfig({ ...process.env, APP_ORIGIN: "http://wallet.example.test" }), null);
  assert.equal(telegramConfig({ ...process.env, TELEGRAM_PAYMENT_CARD: "4".repeat(16) }), null);
  const enabled = await getWallet();
  assert.equal(enabled.telegramAvailable, true);
  assert.equal(enabled.topUpAvailable, false);
  assert.ok(!JSON.stringify(enabled).includes(settings.TELEGRAM_PAYMENT_CARD));
  await create(5000, 401, "unknown");
  await create(5000, 403, account, "https://evil.example.test");
  await create(5000, 403, "b".repeat(64));
  for (const amount of [null, "5000", -1, 999, 1000.1, 10_000_001]) await create(amount, 400);
  await push({}, 403, "wrong");
  await push({ update_id: -1 }, 400);
  await push({ bogus: "z".repeat(66000) }, 413);
  assert.equal(calls.length, 0);
  botName = "other_bot";
  await create(5000, 503);
  allowNextRequest();
  botName = settings.TELEGRAM_BOT_USERNAME;
  webhookURL = "https://other.example.test/api/telegram/webhook";
  await create(5000, 503);
  allowNextRequest();
  webhookURL = origin + "/api/telegram/webhook";
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM telegram_top_ups").get().count, 0);
  console.log("PASS disabled bot, independent gateway, authenticated origin, operator exclusion, limits and webhook secret");

  const item = await create(5000);
  await create(5000, 429);
  assert.equal(item.amountRial, 50000);
  assert.ok(item.expiresAt > Date.now());
  assert.match(item.url, /^https:\/\/t\.me\/Wallet_test_bot\?start=[a-f0-9]{64}$/);
  assert.equal(state(item.id).token_hash, await hash(token(item)));
  assert.equal(state(item.id).user_id, "alice");
  await push(message(payer, `/start ${token(item)}`, null, { chat: { id: payer, type: "group" } }));
  await start(item, operator);
  assert.equal(state(item.id).chat_id, null);
  await start(item);
  const invoice = calls.at(-1).params;
  assert.equal(invoice.chat_id, payer);
  assert.ok(!JSON.stringify(invoice).includes("09990000001"));
  const [buttons, actions] = invoice.reply_markup.inline_keyboard;
  assert.deepEqual(buttons.map(button => button.copy_text.text), ["50000", settings.TELEGRAM_PAYMENT_CARD]);
  assert.equal(actions[0].callback_data, "receipt:" + item.id);
  await start(item, other);
  assert.equal(state(item.id).chat_id, payer);
  assert.ok(!JSON.stringify(calls.at(-1)).includes(settings.TELEGRAM_PAYMENT_CARD));
  await push(callback(item, other));
  assert.equal(state(item.id).prompt_id, null);
  await push(callback(item));
  const prompt = state(item.id).prompt_id;
  assert.equal(calls.at(-1).params.reply_markup.force_reply, true);
  assert.equal(balance(), 0);
  await push(photo(prompt, other));
  await push(photo(prompt + 1));
  assert.equal(state(item.id).status, "bound");
  console.log("PASS expiring deep link, isolated chat, copy buttons, explicit receipt prompt and no credit for a claim");

  const receipt = { ...photo(prompt), update_id: serial++ };
  failedMethod = "sendPhoto";
  await push(receipt, 503);
  assert.equal(state(item.id).review_message_id, null);
  failedMethod = undefined;
  await push(receipt);
  await push(receipt);
  const sent = calls.filter(c => c.method === "sendPhoto");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].params.photo, "full-file" + prompt);
  assert.equal(sent[0].params.chat_id, operator);
  assert.equal(sent[0].params.protect_content, true);
  assert.equal(state(item.id).status, "review");
  assert.equal(state(item.id).token_hash, null);
  const reviewId = sent[0].id;
  await push(review(reviewId, "/approve 50000 123456", other));
  await push(message(operator, "/approve 50000 123456", reviewId, { from: { id: other } }));
  await push(message(operator, "/approve 50000 123456", reviewId, { forward_origin: {} }));
  await push(review(reviewId + 1));
  await push(review(reviewId, "/approve 5000 123456"));
  await push(review(reviewId, "/approve 50000 000000"));
  assert.equal(balance(), 0);
  const approval = { ...review(reviewId, "/approve ۵۰۰۰۰ ۱۲۳۴۵۶"), update_id: serial++ };
  await Promise.all([push(approval), push(approval)]);
  await push(approval);
  await push(review(reviewId, "/reject"));
  assert.equal(balance(), 5000);
  assert.equal(state(item.id).status, "approved");
  const ledger = (await getWallet()).transactions;
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].id, item.id);
  assert.equal(ledger[0].balance_after, 5000);
  assert.equal(ledger[0].reference, "123456");
  console.log("PASS receipt retry, restricted bank review, amount matching, atomic credit and parallel replay");

  const duplicate = await bound();
  await push(photo(duplicate.prompt_id, payer, "file" + prompt));
  assert.equal(state(duplicate.id).status, "bound");
  await push(photo(duplicate.prompt_id));
  const second = state(duplicate.id).review_message_id;
  await push(review(second, "/approve 50000 00123456"));
  assert.equal(state(duplicate.id).status, "review");
  await push(review(second, "/reject"));
  await push(review(second, "/approve 50000 777777"));
  assert.equal(state(duplicate.id).status, "rejected");
  assert.equal(balance(), 5000);
  const over = await bound();
  await push(photo(over.prompt_id));
  db.exec("UPDATE wallets SET balance=9999900 WHERE user_id='alice'");
  await push(review(state(over.id).review_message_id, "/approve 50000 123457"));
  assert.equal(state(over.id).status, "review");
  assert.equal(balance(), 9999900);
  await create(5000, 409);
  db.exec("UPDATE wallets SET balance=5000 WHERE user_id='alice'");
  allowNextRequest();
  const expired = await create(5000);
  db.prepare("UPDATE telegram_top_ups SET expires_at=0 WHERE id=?").run(expired.id);
  await start(expired);
  assert.equal(state(expired.id).chat_id, null);
  assert.equal((await getWallet()).transactions.length, 1);
  console.log("PASS duplicate receipt and bank reference protection, rejection, cap changes and expired links");

  const interrupted = await bound();
  const promptId = interrupted.prompt_id;
  const original = { ...photo(promptId), update_id: serial++ };
  const deliveries = () => calls.filter(call => call.method === "sendPhoto").length;
  const before = deliveries();
  failedMethod = "sendPhoto";
  await push(original, 503);
  failedMethod = undefined;
  await push(callback(interrupted));
  assert.match(calls.at(-1).params.text, /تحویل نشده/);
  await push(photo(promptId, other));
  await push(photo(promptId, payer, "different-file"));
  await push(photo(promptId + 1, payer, "file" + promptId));
  process.env.TELEGRAM_OPERATOR_ID = String(operator + 1);
  await push(photo(promptId));
  process.env.TELEGRAM_OPERATOR_ID = String(operator);
  assert.equal(state(interrupted.id).review_message_id, null);
  assert.equal(deliveries(), before);
  await push(photo(promptId)); // A fresh reply after Telegram's own retries stopped.
  assert.ok(state(interrupted.id).review_message_id);
  assert.equal(state(interrupted.id).receipt_update, original.update_id);
  await push(original);
  await push(photo(promptId));
  await push(callback(interrupted));
  assert.match(calls.at(-1).params.text, /ارسال شد/);
  assert.equal(deliveries(), before + 1);
  assert.equal(balance(), 5000);
  console.log("PASS interrupted delivery resumes only for the same payer, prompt, photo and reviewer");
} finally {
  globalThis.fetch = realFetch;
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
