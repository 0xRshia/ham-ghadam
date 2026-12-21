import { isOrganizerLoginDestination } from "./organizer-navigation";
import { isManshaSellerOrderPath } from "./mansha-navigation";

export function isGameLoginDestination(next: string | null): next is "/game" | "/game/reward/receive" {
  return next === "/game" || next === "/game/reward/receive";
}

/** Restrict login return destinations to known app routes. */
export function loginDestination(next: string | null, host = false, admin = false, canAccessOps = admin) {
  if (isGameLoginDestination(next)) return next;
  if (next && isManshaSellerOrderPath(next)) return next;
  if (next && /^\/(?:cafes(?:\/[\w-]+)?|date-night(?:\/(?:invite|lists|new|[a-f0-9-]{36}))?)(?:\?(?:venue|event|idea)=[\w-]+)?$/.test(next)) return next;
  if (next === "/account/ticket") return next;
  if (canAccessOps && next === "/fast/ops") return next;
  if (host) return "/host";
  if (admin) return next && /^\/admin(?:\/[\w-]+)*(?:\?[^#\s\\]*)?$/.test(next) ? next : "/admin";
  if (next && (
    /^\/(account|reservations)(\?[^#\s\\]*)?$/.test(next) ||
    /^\/events\/[\w-]+(?:\/tickets|\?quantity=[1-6])?$/.test(next) ||
    isOrganizerLoginDestination(next) ||
    /^\/collections\/[\w-]+$/.test(next) ||
    /^\/(?:favorites|following|notifications)$/.test(next)
  )) return next;
  return "/account";
}
