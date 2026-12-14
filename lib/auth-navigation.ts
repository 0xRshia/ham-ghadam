import { isGameLoginDestination, loginDestination } from "./login-destination";
import { isManshaSellerOrderPath, manshaMenuPath } from "./mansha-navigation";

export type AuthMode = "login" | "signup";

export function authHomeHref(layout: string | null) {
  return layout === "v1" || layout === "v2" ? `/?layout=${layout}` : "/";
}

export function authHref(path: "/login" | "/signup", next: string | null, layout: string | null) {
  const params = new URLSearchParams();
  if (next && loginDestination(next) === next) params.set("next", next);
  if (layout === "v1" || layout === "v2") params.set("layout", layout);
  return `${path}${params.size ? `?${params}` : ""}`;
}

// Leaving login must return to a public page, rather than another welcome/auth
// screen or a ticket route which immediately sends guests back to login.
export function authBackHref(mode: AuthMode, next: string | null, layout: string | null) {
  if (mode !== "login") return authHref("/login", next, layout);
  if (!next || loginDestination(next) !== next) return authHomeHref(layout);
  if (isGameLoginDestination(next)) return "/game";
  if (isManshaSellerOrderPath(next)) return manshaMenuPath;
  if (next.startsWith("/date-night")) return "/date-night";
  if (next === "/cafes/new") return "/cafes";
  if (next === "/account/ticket") return authHomeHref(layout);
  return next.replace(/\/tickets$/, "");
}
