// Run manually with the private environment loaded. Never print token-bearing URLs.
import { telegramConfig } from "../lib/telegram-config.ts";

const bot = telegramConfig(process.env);
if (!bot) throw new Error("Incomplete Telegram configuration. See docs/telegram-payments.md.");
async function call(method, payload) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${bot.token}/${method}`, {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(12000),
    });
    const data = await response.json();
    if (response.ok && data.ok) return data.result;
  } catch { /* Fetch errors may contain the bot token. */ }
  throw new Error(`Telegram ${method} failed. Check the private service configuration.`);
}
const identity = await call("getMe", {});
if (identity.username?.toLowerCase() !== bot.username.toLowerCase()) throw new Error("Bot username mismatch.");
const url = `${bot.origin}/api/telegram/webhook`;
const current = await call("getWebhookInfo", {});
if (current.url && current.url !== url) throw new Error("This bot is already assigned to a different endpoint. Use a dedicated bot.");
await call("setWebhook", {
  url, secret_token: bot.secret, allowed_updates: ["message", "callback_query"],
  max_connections: 1, drop_pending_updates: false,
});
console.log("Registered the dedicated payment webhook on", bot.origin);
