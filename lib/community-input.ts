import { ApiError, body, rateLimit, requireUser, sameOrigin } from "./server";

export async function communityWrite(req: Request, action: string, limit: number) {
  sameOrigin(req);
  const user = await requireUser(req);
  await rateLimit(`${action}:${user.id}`, limit);
  const data: Record<string, unknown> = await body(req);
  return { user, data };
}

export function textField(value: unknown, label: string, max: number, optional = false) {
  if (optional && value == null) return "";
  if (typeof value !== "string" || (!optional && !value.trim()) || value.trim().length > max)
    throw new ApiError(400, `«${label}» را با حداکثر ${max.toLocaleString("fa-IR")} نویسه وارد کنید.`);
  return value.trim();
}
