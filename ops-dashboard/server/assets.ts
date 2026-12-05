/// <reference types="vite/client" />

const textFiles = import.meta.glob(["../public/*.{html,css,js}", "../public/assets/*.svg"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as unknown as Record<string, string>;
const binaryFiles = import.meta.glob("../public/assets/*.{png,webp,woff2}", {
  query: "?url&inline",
  import: "default",
  eager: true,
}) as unknown as Record<string, string>;

const contentTypes = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  webp: "image/webp",
  woff2: "font/woff2",
};

export function opsAsset(path: string, head: boolean, headers: Record<string, string>) {
  const filename = "../public/" + (path || "index.html");
  const type = filename.split(".").pop() as keyof typeof contentTypes;
  const text = Object.hasOwn(textFiles, filename) ? textFiles[filename] : undefined;
  const binary = Object.hasOwn(binaryFiles, filename) ? binaryFiles[filename] : undefined;
  if (text === undefined && binary === undefined) return null;

  const content = head ? null : text ?? Uint8Array.from(atob(binary!.split(",")[1]), char => char.charCodeAt(0));
  return new Response(content, {
    headers: { ...headers, "Content-Type": contentTypes[type], "Cache-Control": "no-store" },
  });
}
