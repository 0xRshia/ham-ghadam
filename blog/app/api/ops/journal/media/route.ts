import { boundary, json, readBytes } from "@/lib/http";
import { MAX_IMAGE_BYTES, saveImage } from "@/lib/media";
import { requireOpsJournalBridge } from "@/lib/ops-journal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return boundary(async () => {
    requireOpsJournalBridge(request);
    return json(await saveImage(await readBytes(request, MAX_IMAGE_BYTES), request.headers.get("content-type") || ""), 201);
  });
}
