import { body, boundary, json, requireUser, sameOrigin } from "@/lib/server";
import { createTelegramTopUp } from "@/lib/telegram-payments";

export const POST = (req: Request) => boundary(async () => {
  sameOrigin(req);
  const user = await requireUser(req);
  const { amount } = await body(req, 1000);
  return json(await createTelegramTopUp(user, amount), 201);
});
