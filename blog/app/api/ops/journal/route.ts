import { createHash, timingSafeEqual } from "node:crypto";
import { boundary, json } from "@/lib/http";
import { journalForOperations } from "@/lib/ops-journal";

export const dynamic = "force-dynamic";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function GET(request: Request) {
  return boundary(() => {
    const token = process.env.OPS_JOURNAL_BRIDGE_TOKEN;
    const supplied = request.headers.get("authorization") ?? "";
    if (!token || token.length < 32 || supplied.length > 1024 ||
      !timingSafeEqual(digest(supplied), digest(`Bearer ${token}`))) {
      return json({ error: "دسترسی به فهرست مجله وجود ندارد." }, 401);
    }
    return json(journalForOperations(new URL(request.url).searchParams));
  });
}
