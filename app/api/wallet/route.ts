import { boundary, json, requireUser } from "@/lib/server";
import { walletOverview } from "@/lib/wallet";
import { config } from "@/db";
import { telegramConfig } from "@/lib/telegram-config";

export const GET = (req: Request) => boundary(async () => {
  const user = await requireUser(req);
  const bot = telegramConfig(config());
  return json({ ...await walletOverview(user.id), telegramAvailable: !!bot && user.phone !== bot.operatorPhone });
});
