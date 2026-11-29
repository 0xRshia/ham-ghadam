import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const url = new URL(request.url);
  if (url.hostname === "stage.hmghadam.app" || url.hostname === "app.hmghadam.app") {
    return NextResponse.redirect("https://game.hmghadam.app/game" + url.search, 307);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/game", "/play/squirrel"] };
