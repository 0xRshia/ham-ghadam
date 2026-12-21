import { communityWrite } from "@/lib/community-input";
import { openInvitation } from "@/lib/date-plan-store";
import { boundary, json } from "@/lib/server";

export const POST = (req: Request) => boundary(async () => {
  const { user, data } = await communityWrite(req, "open-invitation", 60);
  return json(await openInvitation(user.id, data.token));
});
