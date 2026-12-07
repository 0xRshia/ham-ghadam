import { boundary, json, readJson } from "@/lib/http";
import { assertReferencedImages } from "@/lib/media";
import { journalForOperations, requireOpsJournalBridge } from "@/lib/ops-journal";
import { savePost } from "@/lib/store";
import { postInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return boundary(() => {
    requireOpsJournalBridge(request);
    return json(journalForOperations(new URL(request.url).searchParams));
  });
}

export async function POST(request: Request) {
  return boundary(async () => {
    requireOpsJournalBridge(request);
    const data = await readJson(request);
    const post = postInput(data.post);
    await assertReferencedImages(post.body, [post.coverImage, post.ogImage]);
    return json({ post: savePost(data.post, undefined, data.publishNow ?? false), serverTime: new Date().toISOString() }, 201);
  });
}
