import { communityWrite } from "@/lib/community-input";
import { createPlan, planFeed } from "@/lib/date-plan-store";
import { boundary, json, requireUser } from "@/lib/server";

export const GET = (req: Request) => boundary(async () => {
  const user = await requireUser(req);
  return json(await planFeed(user.id, new URL(req.url).searchParams.get("next") === "1"));
});

export const POST = (req: Request) => boundary(async () => {
  const { user, data } = await communityWrite(req, "create-plan", 30);
  return json(await createPlan(user.id, data), 201);
});
