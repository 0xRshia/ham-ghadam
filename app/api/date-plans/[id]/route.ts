import { communityWrite } from "@/lib/community-input";
import { changeAttendance, planDetail } from "@/lib/date-plan-store";
import { boundary, json, requireUser } from "@/lib/server";

type Context = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Context) => boundary(async () => {
  const user = await requireUser(req);
  return json(await planDetail(user.id, (await params).id));
});

export const PATCH = (req: Request, { params }: Context) => boundary(async () => {
  const { user, data } = await communityWrite(req, "attendance", 120);
  return json(await changeAttendance(user.id, (await params).id, data.action));
});
