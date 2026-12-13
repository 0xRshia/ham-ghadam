import { config, database } from "@/db";
import { ApiError, hash, randomToken, rateLimit } from "@/lib/server";
import { telegramConfig, type TelegramConfig } from "@/lib/telegram-config";
import { digits, fa } from "@/lib/types";
import { assertWalletAmount, walletBalance } from "@/lib/wallet";
import { WALLET_MAX_BALANCE, walletAmountError } from "@/lib/wallet-limits";

const linkLifetime = 30 * 60_000;
const receiptGrace = 24 * 60 * 60_000;
const unavailable = "پرداخت با تلگرام در حال حاضر در دسترس نیست.";
const startAgain = "از صفحهٔ کیف پول هم‌قدم درخواست تازه بسازید. اگر واریز کرده‌اید دوباره پرداخت نکنید و با پشتیبانی تماس بگیرید.";
const reviewed = "رسید شما برای بررسی واریز به هم‌قدم ارسال شد. تأیید واریز را همین‌جا اطلاع می‌دهیم.";
const awaitingDelivery = "رسید هنوز به مسئول بررسی تحویل نشده است. همان عکس را دوباره در پاسخ به پیام اصلی درخواست رسید بفرستید. دوباره پول واریز نکنید.";
const replyHint = "عکس رسید را در پاسخ (Reply) به پیام درخواست رسید بفرستید.";
const operatorHint = "روی عکس رسید پاسخ دهید. برای تأیید، مبلغ و شماره پیگیری را از گردش حساب بانک وارد کنید.\n/approve مبلغ_ریال کد_پیگیری\nبرای رد رسید\n/reject";

type Message = {
  chat?: { type?: string; id?: number };
  from?: { id?: number; is_bot?: boolean };
  text?: string;
  reply_to_message?: { message_id?: number };
  forward_origin?: unknown;
  photo?: { file_id?: string; file_unique_id?: string }[];
};
type Update = {
  update_id: number;
  message?: Message;
  callback_query?: { id?: string; message?: Message; from?: Message["from"]; data?: string };
};
type Intent = {
  id: string; user_id: string; amount: number; status: "created" | "bound" | "review" | "approved" | "rejected";
  chat_id: number; expires_at: number; review_message_id: number | null; decision_update: number | null;
};
type TelegramResponse = { ok: boolean; result?: { message_id?: number; username?: string; url?: string } };

export function requireTelegram() {
  const bot = telegramConfig(config());
  if (!bot) throw new ApiError(503, unavailable);
  return bot;
}

export async function createTelegramTopUp(user: { id: string; phone: string }, amount: unknown) {
  const bot = requireTelegram();
  if (user.phone === bot.operatorPhone) throw new ApiError(403, "بررسی‌کننده نمی‌تواند کیف پول خود را با ربات شارژ کند.");
  assertWalletAmount(amount, await walletBalance(user.id));
  await rateLimit(`telegram-top-up:${user.id}`, 10, 5000);
  // A stale username could send a payer to a different bot. Verify the live
  // identity and dedicated webhook before handing out any deep link.
  const [identity, webhook] = await Promise.all([
    call(bot, "getMe", {}), call(bot, "getWebhookInfo", {}),
  ]);
  if (identity?.username?.toLowerCase() !== bot.username.toLowerCase() || webhook?.url !== `${bot.origin}/api/telegram/webhook`)
    throw new ApiError(503, unavailable);
  const token = randomToken();
  const id = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + linkLifetime;
  await database().prepare(`INSERT INTO telegram_top_ups(id,user_id,amount,token_hash,status,created_at,expires_at)
    VALUES(?,?,?,?,'created',?,?)`).bind(id, user.id, amount, await hash(token), now, expiresAt).run();
  return { id, url: `https://t.me/${bot.username}?start=${token}`, expiresAt, amountRial: amount * 10 };
}

// Never propagate Telegram error details, which can include secrets or private data.
async function call(bot: TelegramConfig, method: string, data: Record<string, unknown>) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${bot.token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
      body: JSON.stringify(data), signal: AbortSignal.timeout(8000),
    });
    // A payer may block the bot. Their choice must not stall other updates.
    if (response.status === 403 && method === "sendMessage" && data.chat_id !== bot.operator) return;
    if (response.ok) {
      const result = await response.json() as TelegramResponse;
      if (result.ok) return result.result;
    }
  } catch { /* Retry through Telegram's webhook transport. */ }
  throw new ApiError(503, unavailable);
}

const send = (bot: TelegramConfig, chat: number, text: string, reply_markup?: object) =>
  call(bot, "sendMessage", { chat_id: chat, text, reply_markup, protect_content: true });

async function start(bot: TelegramConfig, chat: number, token: string) {
  const db = database();
  // Opening a link a second time is safe only within the first private chat.
  const item = await db.prepare(`UPDATE telegram_top_ups SET chat_id=?,status='bound'
    WHERE token_hash=? AND expires_at>? AND (chat_id IS NULL OR chat_id=?) AND status IN ('created','bound')
    RETURNING *`).bind(chat, await hash(token), Date.now(), chat).first<Intent>();
  if (!item) return send(bot, chat, startAgain);
  const account = await db.prepare("SELECT phone FROM users WHERE id=?").bind(item.user_id).first<{ phone: string }>();
  if (!account || account.phone === bot.operatorPhone || walletAmountError(item.amount, await walletBalance(item.user_id)))
    return send(bot, chat, "این حساب امکان دریافت این مبلغ را ندارد. واریز نکنید.");
  const amount = String(item.amount * 10);
  const deadline = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" }).format(item.expires_at);
  return send(bot, chat, [
    `افزایش ${fa(item.amount)} اعتبار کیف پول هم‌قدم`,
    `چهار رقم آخر شمارهٔ حساب کاربری شما  ${account.phone.slice(-4)}`,
    "اگر این شماره متعلق به شما نیست، پرداخت نکنید.",
    "",
    `تا ساعت ${deadline} به وقت تهران، دقیقاً ${amount} ریال به کارت زیر واریز کنید 👇`,
    bot.card, bot.holder,
    "",
    "پس از واریز، عکس رسید را بفرستید. اعتبار بعد از بررسی گردش حساب اضافه می‌شود. امکان برداشت وجه از کیف پول وجود ندارد.",
  ].join("\n"), { inline_keyboard: [
    [{ text: "کپی مبلغ", copy_text: { text: amount } }, { text: "کپی شماره کارت", copy_text: { text: bot.card } }],
    [{ text: "✅ پرداخت کردم | ارسال رسید", callback_data: `receipt:${item.id}` }],
  ] });
}

async function requestReceipt(bot: TelegramConfig, chat: number, id: string) {
  const db = database();
  const item = await db.prepare("SELECT * FROM telegram_top_ups WHERE id=? AND chat_id=?")
    .bind(id, chat).first<Intent>();
  if (item?.status === "review") return send(bot, chat, item.review_message_id ? reviewed : awaitingDelivery);
  if (!item || item.expires_at + receiptGrace < Date.now()) return send(bot, chat, startAgain);
  if (item.status !== "bound") return send(bot, chat, "این درخواست بسته شده است. وضعیت کیف پول را در هم‌قدم ببینید.");
  const prompt = await send(bot, chat, [
    `عکس رسید ${fa(item.amount * 10)} ریالی را در پاسخ به همین پیام بفرستید.`,
    "فقط مبلغ، تاریخ، مقصد و شمارهٔ پیگیری را خوانا بگذارید. اطلاعات حساس را بپوشانید و رمز یا کد پیامکی نفرستید.",
    "عکس در تلگرام برای مسئول بررسی واریز هم‌قدم ارسال می‌شود.",
  ].join("\n"), { force_reply: true, input_field_placeholder: "عکس رسید را پیوست کنید" });
  if (prompt?.message_id) await db.prepare("UPDATE telegram_top_ups SET prompt_id=? WHERE id=? AND status='bound'").bind(prompt.message_id, id).run();
}

async function receipt(bot: TelegramConfig, chat: number, message: Message, updateId: number) {
  const photo = message.photo?.at(-1);
  const prompt = message.reply_to_message?.message_id;
  if (!prompt || typeof photo?.file_id !== "string" || !photo.file_id || typeof photo.file_unique_id !== "string" || !photo.file_unique_id)
    return send(bot, chat, replyHint);
  const db = database();
  const receiptHash = await hash(photo.file_unique_id);
  // Telegram may stop retrying after an outage. A fresh reply can resume
  // delivery only for the same photo, chat, prompt and reviewer. Preserve
  // the first update ID so its own webhook retries stay idempotent.
  const item = await db.prepare(`UPDATE telegram_top_ups SET status='review',receipt_hash=?,receipt_update=COALESCE(receipt_update,?),operator_id=?,token_hash=NULL
    WHERE chat_id=? AND prompt_id=? AND (
      (status='bound' AND expires_at>? AND NOT EXISTS(SELECT 1 FROM telegram_top_ups WHERE receipt_hash=?))
      OR (status='review' AND receipt_hash=? AND operator_id=?)
    ) RETURNING *`)
    .bind(receiptHash, updateId, bot.operator, chat, prompt, Date.now() - receiptGrace, receiptHash, receiptHash, bot.operator)
    .first<Intent>();
  if (!item) return send(bot, chat, "این رسید یا درخواست قبلاً ثبت شده یا معتبر نیست. اگر پول واریز کرده‌اید، دوباره پرداخت نکنید و با پشتیبانی تماس بگیرید.");
  if (!item.review_message_id) {
    const reviewMessage = await call(bot, "sendPhoto", {
      chat_id: bot.operator, photo: photo.file_id, protect_content: true,
      caption: [
        `درخواست ${item.id}`, `واریز به کارت با چهار رقم آخر ${bot.card.slice(-4)}`,
        `مبلغ مورد انتظار ${item.amount * 10} ریال`,
        "عکس، مدرک قطعی واریز نیست. ابتدا مبلغ، زمان، مقصد و شناسهٔ یکتای واریز را با گردش حساب تطبیق دهید.",
        operatorHint,
      ].join("\n"),
    });
    if (!reviewMessage?.message_id) throw new ApiError(503, unavailable);
    await db.prepare("UPDATE telegram_top_ups SET review_message_id=? WHERE id=? AND review_message_id IS NULL")
      .bind(reviewMessage.message_id, item.id).run();
  }
  return send(bot, chat, reviewed);
}

// An incoming receipt or callback can never authorize payment. Only an explicit
// reply by the configured operator to the exact review message can do so.
async function review(bot: TelegramConfig, message: Message, updateId: number) {
  const reply = message.reply_to_message?.message_id;
  const text = digits(message.text?.trim() || "");
  const approve = /^\/approve\s+([1-9]\d{0,8})\s+(\d{6,32})$/.exec(text);
  const reference = approve?.[2].replace(/^0+/, "") || null;
  if (!reply || (text !== "/reject" && !reference)) return send(bot, bot.operator, operatorHint);
  const db = database();
  const item = await db.prepare(`SELECT t.* FROM telegram_top_ups t JOIN users u ON u.id=t.user_id
    WHERE t.operator_id=? AND t.review_message_id=? AND t.chat_id<>? AND u.phone<>?`)
    .bind(bot.operator, reply, bot.operator, bot.operatorPhone).first<Intent>();
  if (!item || (item.status !== "review" && item.decision_update !== updateId))
    return send(bot, bot.operator, "این رسید برای بررسی در دسترس نیست یا قبلاً بررسی شده است.");
  if (approve && Number(approve[1]) !== item.amount * 10)
    return send(bot, bot.operator, "مبلغ ریالی با درخواست هم‌خوانی ندارد. اعتبار اضافه نشد.");
  const status = approve ? "approved" : "rejected";
  if (item.status === "review") {
    // The migration trigger credits the wallet in this very statement. The
    // predicates are checked under the same SQLite write lock as the trigger.
    const decision = await db.prepare(`UPDATE telegram_top_ups SET status=?,bank_reference=?,decision_update=?,decided_at=?
      WHERE id=? AND status='review' AND operator_id=? AND chat_id<>?
        AND EXISTS(SELECT 1 FROM users WHERE id=telegram_top_ups.user_id AND phone<>?)
        AND (? IS NULL OR (
          NOT EXISTS(SELECT 1 FROM telegram_top_ups WHERE bank_reference=?)
          AND amount+COALESCE((SELECT balance FROM wallets WHERE user_id=telegram_top_ups.user_id),0)<=?
        )) RETURNING id`)
      .bind(status, reference, updateId, Date.now(), item.id, bot.operator, bot.operator, bot.operatorPhone,
        reference, reference, WALLET_MAX_BALANCE).first();
    if (!decision) return send(bot, bot.operator, "ثبت نشد. تکراری بودن شمارهٔ پیگیری، وضعیت درخواست و سقف کیف پول را بررسی کنید. در صورت واریز واقعی، پیگیری مالی لازم است.");
  }
  await send(bot, item.chat_id, approve
    ? `واریز شما تأیید شد. ${fa(item.amount)} اعتبار به کیف پول هم‌قدم اضافه شد.`
    : "واریز شما تأیید نشد. اگر پرداخت کرده‌اید، دوباره پول نریزید و با شمارهٔ پیگیری بانک به پشتیبانی مراجعه کنید.",
  { inline_keyboard: [[{ text: "مشاهدهٔ کیف پول", url: `${bot.origin}/wallet` }]] });
  return send(bot, bot.operator, `${approve ? "اعتبار ثبت شد" : "رسید رد شد"}\n${item.id}`);
}

export async function handleTelegramUpdate(bot: TelegramConfig, update: Update) {
  const callback = update.callback_query;
  const message = callback ? callback.message : update.message;
  const sender = callback ? callback.from : message?.from;
  const chat = message?.chat?.id;
  if (!message || message.chat?.type !== "private" || !chat || !Number.isSafeInteger(chat) || chat < 1 ||
      sender?.id !== chat || sender.is_bot || message.forward_origin) return;
  if (callback) {
    if (typeof callback.id !== "string" || typeof callback.data !== "string" || chat === bot.operator) return;
    // Telegram stops displaying the loading indicator once this is answered.
    await call(bot, "answerCallbackQuery", { callback_query_id: callback.id }).catch(() => {});
    const match = /^receipt:([a-f0-9-]{36})$/.exec(callback.data);
    if (match) await requestReceipt(bot, chat, match[1]);
    return;
  }
  if (chat === bot.operator) return review(bot, message, update.update_id);
  if (Array.isArray(message.photo)) return receipt(bot, chat, message, update.update_id);
  const token = /^\/start ([a-f0-9]{64})$/.exec(message.text || "")?.[1];
  if (token) return start(bot, chat, token);
  return send(bot, chat, "برای افزایش اعتبار، مبلغ را در کیف پول هم‌قدم انتخاب کنید و «کارت‌به‌کارت در تلگرام» را بزنید.",
    { inline_keyboard: [[{ text: "ورود به کیف پول", url: `${bot.origin}/wallet` }]] });
}
