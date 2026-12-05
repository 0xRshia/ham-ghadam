import { createEventCategory } from "@/lib/event-categories";
import { requireFast } from "@/lib/fast-auth";
import { body, boundary, json, sameOrigin } from "@/lib/server";

export const POST = (req: Request) => boundary(async () => {
  sameOrigin(req);
  await requireFast(req, true);
  const { label } = await body(req, 1024);
  return json({ category: await createEventCategory(label) }, 201);
});
