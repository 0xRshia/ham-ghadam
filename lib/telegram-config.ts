// Shared with the operator-only webhook setup script. Never import into client code.
export function telegramConfig(env: Cloudflare.Env) {
  const {
    APP_ORIGIN: origin, TELEGRAM_BOT_TOKEN: token, TELEGRAM_BOT_USERNAME: username,
    TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_OPERATOR_ID: operatorId,
    TELEGRAM_OPERATOR_PHONE: operatorPhone, TELEGRAM_PAYMENT_CARD: card,
    TELEGRAM_PAYMENT_HOLDER: holder,
  } = env;
  if (!origin || !URL.canParse(origin) || new URL(origin).protocol !== "https:" ||
      new URL(origin).origin !== origin.replace(/\/$/, "") ||
      !token || !/^[1-9]\d{4,15}:[\w-]{30,128}$/.test(token) ||
      !username || !/^[a-z][a-z0-9_]{1,28}bot$/i.test(username) ||
      !secret || !/^[\w-]{32,256}$/.test(secret) ||
      !operatorId || !/^[1-9]\d{0,15}$/.test(operatorId) || !Number.isSafeInteger(Number(operatorId)) ||
      !operatorPhone || !/^09\d{9}$/.test(operatorPhone) ||
      !card || !/^[1-9]\d{15}$/.test(card) ||
      !holder?.trim() || holder.length > 80 || /[\r\n]/.test(holder)) return null;
  // Reject common typos before giving any transfer instructions.
  const checksum = [...card].reduce((total, char, index) => {
    const n = Number(char) * (index % 2 ? 1 : 2);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  if (checksum % 10 !== 0) return null;
  return { origin: new URL(origin).origin, token, username, secret, operator: Number(operatorId), operatorPhone, card, holder: holder.trim() };
}
export type TelegramConfig = NonNullable<ReturnType<typeof telegramConfig>>;
