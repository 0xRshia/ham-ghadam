/**
 * How an event photo sits in a fixed frame: the focal point (percent of the
 * image's width and height) stays in view, and zoom enlarges around it. Photos
 * always fill their frame proportionally, so nothing is stretched.
 */
export type PhotoFraming = { x: number; y: number; zoom: number };
export const DEFAULT_FRAMING: PhotoFraming = { x: 50, y: 50, zoom: 1 };
export const MAX_ZOOM = 4;

const round = (value: number, precision = 10) => Math.round(value * precision) / precision;

/** A valid framing, or null for missing or invalid input (the default applies). */
export function parseFraming(value: unknown): PhotoFraming | null {
  let raw = value;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { return null; }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { x, y, zoom } = raw as Record<string, unknown>;
  if (![x, y, zoom].every(item => typeof item === "number" && Number.isFinite(item))) return null;
  if ((x as number) < 0 || (x as number) > 100 || (y as number) < 0 || (y as number) > 100 || (zoom as number) < 1 || (zoom as number) > MAX_ZOOM) return null;
  // The slider moves in 0.05× steps. Keep both digits through storage and decoding.
  return { x: round(x as number), y: round(y as number), zoom: round(zoom as number, 100) };
}

/** Inline style for an <img> that fills its frame. */
export function framingStyle(framing?: PhotoFraming | null) {
  const { x, y, zoom } = framing ?? DEFAULT_FRAMING;
  return {
    objectFit: "cover" as const,
    objectPosition: `${x}% ${y}%`,
    ...(zoom > 1 ? { transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` } : {}),
  };
}

/** The same style as a CSS declaration list, for static pages. */
export function framingCss(framing?: PhotoFraming | null) {
  const { x, y, zoom } = framing ?? DEFAULT_FRAMING;
  return `object-fit:cover;object-position:${x}% ${y}%` + (zoom > 1 ? `;transform:scale(${zoom});transform-origin:${x}% ${y}%` : "");
}

/** Frames each photo appears in, with the export size an editor or AI should target. */
export const PHOTO_FRAMES = {
  card: [
    { id: "feature", label: "کارت شاخص و صفحهٔ اصلی", width: 250, height: 290, export: [1000, 1160], ratio: "25:29" },
    { id: "wide", label: "کارت عریض", width: 240, height: 140, export: [1200, 700], ratio: "12:7" },
    { id: "list", label: "فهرست و جست‌وجو", width: 88, height: 96, export: [880, 960], ratio: "11:12" },
  ],
  poster: [
    { id: "detail", label: "بالای صفحهٔ رویداد", width: 327, height: 240, export: [1308, 960], ratio: "327:240" },
  ],
} as const;
