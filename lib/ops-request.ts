import { ApiError } from "@/lib/server";

export async function readOpsJson(req: Request, limit: number) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "قالب درخواست باید JSON باشد.");
  }
  if (Number(req.headers.get("content-length")) > limit) {
    throw new ApiError(413, "اندازهٔ درخواست از سقف مجاز بیشتر است.");
  }
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError(400, "درخواست خالی است.");
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new ApiError(413, "اندازهٔ درخواست از سقف مجاز بیشتر است.");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  text += decoder.decode();
  try {
    const data = JSON.parse(text) as unknown;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Expected an object");
    return data as Record<string, unknown>;
  } catch {
    throw new ApiError(400, "محتوای JSON معتبر نیست.");
  }
}
