import { boundary, json, sameOrigin } from "@/lib/server";
import { requireFast } from "@/lib/fast-auth";
import { discardEventRequest, readEventSubmission } from "@/lib/event-media";
import { saveEventPhotos } from "@/lib/event-photos";
import { fastCopy } from "@/locales/fast-fa";
type Context = { params: Promise<{ id: string }> };

// Admin photo editor: card cover, original poster and their framing.
export const POST = (req: Request, context: Context) => boundary(async () => {
  try { sameOrigin(req); await requireFast(req, true); }
  catch (error) { await discardEventRequest(req); throw error; }
  const { data, uploads } = await readEventSubmission(req, 16000, ["cover", "card"]);
  return json({ event: await saveEventPhotos((await context.params).id, data, uploads) });
}, { operation: "fast.events.photos", message: fastCopy.saveFailed });
