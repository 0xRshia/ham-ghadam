import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import type { Root } from "mdast";

const localPhoto = /^\/media\/[a-f0-9-]{36}\.webp$/;

// Some pasted photos have a partial image opener before a complete media link.
// Repair only a standalone local photo. Keep normal links, code and the draft intact.
function recoverPastedPhoto() {
  return (tree: Root) => {
    for (const block of tree.children) {
      if (block.type !== "paragraph" || block.children.length !== 2) continue;
      const [prefix, link] = block.children;
      if (prefix.type !== "text" || !/^!\[\p{L}?$/u.test(prefix.value)) continue;
      if (link.type !== "link" || !localPhoto.test(link.url) || link.children.length !== 1) continue;
      const [caption] = link.children;
      if (caption.type === "text") {
        block.children = [{ type: "image", url: link.url, alt: caption.value }];
      }
    }
  };
}

export function Markdown({ children, headingIds }: { children: string; headingIds?: Map<number, string> }) {
  const heading: Components["h2"] = ({ node, children }) => {
    const id = headingIds?.get(node?.position?.start.line ?? 0);
    const Tag = node?.tagName === "h3" || node?.tagName === "h4" || node?.tagName === "h5" || node?.tagName === "h6" ? node.tagName : "h2";
    return <Tag id={id} tabIndex={id ? -1 : undefined}>{children}</Tag>;
  };
  return <div className="prose"><ReactMarkdown skipHtml remarkPlugins={[recoverPastedPhoto]} urlTransform={defaultUrlTransform} components={{
    h1: heading,
    h2: heading,
    h3: heading,
    h4: heading,
    h5: heading,
    h6: heading,
    a: ({ href, children }) => <a href={href} rel={href?.startsWith("https://") ? "noopener noreferrer" : undefined}>{children}</a>,
    img: ({ src, alt }) => typeof src === "string" && localPhoto.test(src)
      ? <img src={src} alt={alt || ""} loading="lazy" decoding="async" width={1200} height={800} /> : null,
  }}>{children}</ReactMarkdown></div>;
}
