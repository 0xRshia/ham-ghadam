import { boundary, json, readJson } from "@/lib/http";
import { assertReferencedImages } from "@/lib/media";
import { requireOpsJournalBridge } from "@/lib/ops-journal";
import { deletePost, getPost, savePost } from "@/lib/store";
import { BlogError, postInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  return boundary(async () => {
    requireOpsJournalBridge(request);
    const post = getPost((await params).id);
    if (!post) throw new BlogError(404, "محتوا پیدا نشد.");
    return json({ post });
  });
}

export async function PUT(request: Request, { params }: Context) {
  return boundary(async () => {
    requireOpsJournalBridge(request);
    const data = await readJson(request);
    const post = postInput(data.post);
    await assertReferencedImages(post.body, [post.coverImage, post.ogImage]);
    return json({ post: savePost(data.post, (await params).id, data.publishNow ?? false), serverTime: new Date().toISOString() });
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return boundary(async () => {
    requireOpsJournalBridge(request);
    const data = await readJson(request);
    deletePost((await params).id, data.version);
    return json({ deleted: true });
  });
}
