import { ApiError, body, boundary, hash, json } from "@/lib/server";
import { handleTelegramUpdate, requireTelegram } from "@/lib/telegram-payments";

export const POST = (req: Request) => boundary(async () => {
  const bot = requireTelegram();
  const secret = req.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!secret || secret.length > 256 || await hash(secret) !== await hash(bot.secret))
    throw new ApiError(403, "درخواست غیرمجاز است.");
  const update = await body(req, 64 * 1024);
  if (!Number.isSafeInteger(update.update_id) || update.update_id < 0)
    throw new ApiError(400, "شناسهٔ پیام معتبر نیست.");
  await handleTelegramUpdate(bot, update);
  return json({ ok: true });
});
