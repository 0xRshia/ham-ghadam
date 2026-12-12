"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { api, ClientError } from "@/lib/client";
import { DEFAULT_FRAMING, framingStyle, MAX_ZOOM, PHOTO_FRAMES, type PhotoFraming } from "@/lib/event-framing";
import type { FastEvent } from "@/lib/fast-types";
import { IMAGE_FILE_ACCEPT } from "@/lib/media-policy";
import { validateImages } from "@/lib/validate-images";
import styles from "./fast.module.css";
import editor from "./event-photo-editor.module.css";

type Frame = (typeof PHOTO_FRAMES)[keyof typeof PHOTO_FRAMES][number];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const same = (a: PhotoFraming | null | undefined, b: PhotoFraming | null | undefined) =>
  (a ?? DEFAULT_FRAMING).x === (b ?? DEFAULT_FRAMING).x && (a ?? DEFAULT_FRAMING).y === (b ?? DEFAULT_FRAMING).y && (a ?? DEFAULT_FRAMING).zoom === (b ?? DEFAULT_FRAMING).zoom;

/** Text to hand an image AI together with the photo, so it returns the exact size this frame needs. */
export function aiPrompt(frame: Frame) {
  const [width, height]: readonly number[] = frame.export;
  const shape = width > height ? "landscape" : width < height ? "portrait" : "square";
  return `Extend this event poster into a ${width} × ${height} pixel image (aspect ratio ${frame.ratio}, ${shape}). ` +
    "Keep the original poster exactly as it is: do not crop, redraw, translate or change any text, Persian lettering, logos, faces or details. " +
    "Keep it whole and centred, and only generate new background around it (outpainting) that continues its colours, textures and lighting naturally, " +
    `so the whole canvas is filled with no borders, frames or added text. Return one JPG or PNG at exactly ${width} × ${height} pixels.`;
}

function FramePreview({ src, frame, framing, alt }: { src: string | null; frame: Frame; framing: PhotoFraming; alt: string }) {
  return <figure className={editor.preview} style={{ inlineSize: frame.width }}>
    <div className={editor.frame} style={{ aspectRatio: `${frame.width} / ${frame.height}` }}>
      {src ? <ResponsiveImage poster src={src} sizes="960px" loading="eager" alt={alt} style={framingStyle(framing)} /> : <span>بدون تصویر</span>}
    </div>
    <figcaption>{frame.label}<span dir="ltr">{frame.width}×{frame.height}</span></figcaption>
  </figure>;
}

function PromptList({ frames }: { frames: readonly Frame[] }) {
  const [copied, setCopied] = useState("");
  return <details className={editor.prompts}>
    <summary>پرامپت هوش مصنوعی برای ساخت تصویر با اندازهٔ درست</summary>
    <p className={styles.muted}>عکس اصلی را همراه یکی از این متن‌ها به ابزار هوش مصنوعی تصویر بدهید، سپس خروجی را همین‌جا بارگذاری کنید. متن انگلیسی است چون ابزارها آن را دقیق‌تر اجرا می‌کنند.</p>
    {frames.map(frame => <div key={frame.id} className={editor.prompt}>
      <div className={editor.promptHead}><strong>{frame.label}</strong><span dir="ltr">{frame.export[0]} × {frame.export[1]} px · {frame.ratio}</span>
        <button type="button" className="button outline" onClick={() => void navigator.clipboard.writeText(aiPrompt(frame)).then(() => setCopied(frame.id), () => setCopied(""))}>
          {copied === frame.id ? "کپی شد" : "کپی پرامپت"}</button></div>
      <textarea readOnly dir="ltr" rows={4} value={aiPrompt(frame)} onFocus={event => event.currentTarget.select()} />
    </div>)}
  </details>;
}

/** Drag the photo inside the main frame to choose what stays in view; zoom enlarges around that point. */
function FramingControls({ src, frames, framing, onChange, disabled, alt }: {
  src: string | null; frames: readonly Frame[]; framing: PhotoFraming; onChange: (framing: PhotoFraming) => void; disabled: boolean; alt: string;
}) {
  const main = frames[0];
  const drag = useRef<{ pointer: number; x: number; y: number; start: PhotoFraming; excessX: number; excessY: number } | null>(null);
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (disabled || !src || !event.isPrimary || event.button !== 0) return;
    const image = event.currentTarget.querySelector("img");
    if (!image?.naturalWidth || !image.naturalHeight) return;
    const { width, height } = event.currentTarget.getBoundingClientRect();
    // Each axis pans through just the image pixels outside the frame after cover and zoom.
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * framing.zoom;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY, start: framing,
      excessX: image.naturalWidth * scale - width, excessY: image.naturalHeight * scale - height,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (disabled || !current || event.pointerId !== current.pointer) return;
    const pan = (start: number, delta: number, excess: number) => excess < 0.5 ? start : clamp(start - delta / excess * 100, 0, 100);
    const x = pan(current.start.x, event.clientX - current.x, current.excessX);
    const y = pan(current.start.y, event.clientY - current.y, current.excessY);
    onChange({ ...framing, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  function nudge(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || !src) return;
    const step = event.shiftKey ? 10 : 2;
    const delta = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    onChange({ ...framing, x: clamp(framing.x + delta[0], 0, 100), y: clamp(framing.y + delta[1], 0, 100) });
  }
  return <div className={editor.controls}>
    <div className={editor.stage}>
      <div className={`${editor.frame} ${editor.editable}`} style={{ maxInlineSize: 340, aspectRatio: `${main.width} / ${main.height}` }}
        role="slider" tabIndex={disabled || !src ? -1 : 0} aria-label={`جای عکس در ${main.label}؛ با کلیدهای جهت جابه‌جا کنید`}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(framing.x)}
        aria-valuetext={`افقی ${Math.round(framing.x)}٪، عمودی ${Math.round(framing.y)}٪`} aria-disabled={disabled || !src}
        onKeyDown={nudge}
        onPointerDown={startDrag} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}>
        {src ? <ResponsiveImage poster src={src} sizes="960px" priority alt={alt} draggable={false} style={framingStyle(framing)} /> : <span>بدون تصویر</span>}
      </div>
      <p className={styles.muted}>عکس را درون قاب بکشید تا بخش مهم آن دیده شود. کلیدهای جهت دقیق‌تر جابه‌جا می‌کنند.</p>
    </div>
    <div className={editor.sliders}>
      <label className={styles.field}>بزرگ‌نمایی <span dir="ltr">{framing.zoom.toFixed(2)}×</span>
        <input type="range" min={1} max={MAX_ZOOM} step={0.05} value={framing.zoom} disabled={disabled || !src}
          onChange={event => onChange({ ...framing, zoom: Number(event.target.value) })} /></label>
      <button type="button" className="button outline" disabled={disabled || same(framing, DEFAULT_FRAMING)} onClick={() => onChange(DEFAULT_FRAMING)}>بازگشت به وسط و اندازهٔ کامل</button>
    </div>
    <div className={editor.previews}>{frames.map(frame => <FramePreview key={frame.id} src={src} frame={frame} framing={framing} alt="" />)}</div>
  </div>;
}

// Match the public poster variant for transparent padding before the first save.
// Keep the original File for upload and bound the size of the local pixel scan.
async function trimmedPreview(file: File) {
  if (process.env.NEXT_PUBLIC_MEDIA_VARIANTS !== "true" || file.type === "image/jpeg") return null;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const width = canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  const height = canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  try { ctx?.drawImage(bitmap, 0, 0, width, height); }
  finally { bitmap.close(); }
  if (!ctx) return null;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] <= 1) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = y;
    }
  }
  if (right < left || (!left && !top && right === width - 1 && bottom === height - 1)) return null;
  const cropped = ctx.getImageData(left, top, right - left + 1, bottom - top + 1);
  canvas.width = cropped.width;
  canvas.height = cropped.height;
  ctx.putImageData(cropped, 0, 0);
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
}

function useFilePreview() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    void trimmedPreview(file).then(blob => {
      if (blob && !cancelled) setUrl(URL.createObjectURL(blob));
    }).catch(() => { /* Keep the unmodified preview if this browser cannot trim it. */ });
    return () => { cancelled = true; };
  }, [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return { file, url, choose(next: File | null) { setFile(next); setUrl(next ? URL.createObjectURL(next) : null); } };
}

export function EventPhotoEditor({ initial }: { initial: FastEvent }) {
  const [event, setEvent] = useState(initial);
  const [cardFraming, setCardFraming] = useState<PhotoFraming>(initial.card_framing ?? DEFAULT_FRAMING);
  const [posterFraming, setPosterFraming] = useState<PhotoFraming>(initial.poster_framing ?? DEFAULT_FRAMING);
  const [removeCard, setRemoveCard] = useState(false);
  const card = useFilePreview(), poster = useFilePreview();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [saved, setSaved] = useState(false);
  const original = poster.url ?? event.image ?? event.thumbnail;
  const cardSource = card.url ?? (removeCard ? null : event.card_image) ?? original;
  const cardChanged = !same(cardFraming, event.card_framing);
  const posterChanged = !same(posterFraming, event.poster_framing);
  const dirty = !!card.file || !!poster.file || removeCard || cardChanged || posterChanged;
  useEffect(() => {
    if (!dirty) return;
    const warn = (unload: BeforeUnloadEvent) => { unload.preventDefault(); unload.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function pick(target: ReturnType<typeof useFilePreview>, files: FileList | null) {
    const file = files?.[0] ?? null;
    const problem = file && validateImages([file]);
    if (problem) { setError(problem); return; }
    setError(""); setSaved(false); target.choose(file);
  }
  async function save() {
    if (busy || !dirty) return;
    setBusy(true); setError(""); setSaved(false);
    try {
      const form = new FormData();
      form.set("data", JSON.stringify({
        revision: event.revision,
        expected: {
          card_image: event.card_image ?? null, card_framing: event.card_framing ?? null,
          poster_image: event.image ?? event.thumbnail ?? null, poster_framing: event.poster_framing ?? null,
        },
        card: card.file ? "replace" : removeCard ? "remove" : "keep",
        poster: poster.file ? "replace" : "keep",
        ...(cardChanged ? { card_framing: same(cardFraming, DEFAULT_FRAMING) ? null : cardFraming } : {}),
        ...(posterChanged ? { poster_framing: same(posterFraming, DEFAULT_FRAMING) ? null : posterFraming } : {}),
      }));
      if (card.file) form.set("card", card.file);
      if (poster.file) form.set("cover", poster.file);
      const result = await api<{ event: FastEvent }>(`/api/fast/events/${event.id}/photos`, form, "POST");
      setEvent(result.event); card.choose(null); poster.choose(null); setRemoveCard(false);
      setCardFraming(result.event.card_framing ?? DEFAULT_FRAMING); setPosterFraming(result.event.poster_framing ?? DEFAULT_FRAMING);
      setSaved(true);
    } catch (error) {
      setError(error instanceof ClientError && error.status === 409
        ? "این عکس یا اطلاعات رویداد هم‌زمان تغییر کرده است. صفحه را تازه کنید و قاب‌بندی جدید را بررسی کنید."
        : (error as Error).message);
    }
    finally { setBusy(false); }
  }
  return <>
    <div className={styles.heading}><div className={editor.title}><h1>عکس‌های {event.title}</h1><p>کاور کارت‌ها و پوستر اصلی صفحهٔ رویداد</p></div>
      <div className={styles.actions}><AppLink className="button outline" href={`/events/${encodeURIComponent(event.id)}`}>مشاهدهٔ رویداد</AppLink><AppLink className="button outline" href={`/fast/events/${encodeURIComponent(event.id)}`}>ویرایش رویداد</AppLink></div></div>
    <p className={styles.notice}>عکس‌ها در هر قاب بدون کشیدگی و متناسب پر می‌شوند. با کشیدن و بزرگ‌نمایی، بخشی را که باید دیده شود انتخاب کنید. کاربر با زدن پوستر در صفحهٔ رویداد، نسخهٔ کامل آن را با حاشیه می‌بیند.</p>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <section className={styles.card}>
        <h2>کاور کارت‌ها</h2>
        <p className={styles.muted}>در کارت‌های وب‌اپ، فهرست‌ها و صفحهٔ اصلی hmghadam.app نمایش داده می‌شود. اگر کاور جداگانه بارگذاری نشود، پوستر اصلی استفاده می‌شود.</p>
        <div className={styles.actions}>
          <label className={styles.field}>{event.card_image && !removeCard ? "جایگزینی کاور کارت" : "بارگذاری کاور جداگانه"}
            <input key={`card-${event.revision}-${event.card_image}`} type="file" accept={IMAGE_FILE_ACCEPT} disabled={busy} onChange={event => pick(card, event.target.files)} /></label>
          {(card.file || (event.card_image && !removeCard)) && <button type="button" className="button outline" disabled={busy}
            onClick={() => { card.choose(null); setRemoveCard(!!event.card_image); setSaved(false); }}>حذف کاور جداگانه و استفاده از پوستر اصلی</button>}
        </div>
        <FramingControls src={cardSource} frames={PHOTO_FRAMES.card} framing={cardFraming} disabled={busy} alt={`کاور ${event.title}`}
          onChange={next => { setCardFraming(next); setSaved(false); }} />
        <PromptList frames={PHOTO_FRAMES.card} />
      </section>
      <section className={styles.card}>
        <h2>پوستر اصلی</h2>
        <p className={styles.muted}>بالای صفحهٔ رویداد و در نمای کامل تصویر نمایش داده می‌شود.</p>
        {event.sheet_managed ? <p className={styles.muted}>پوستر این رویداد از Google Sheets می‌آید و همان‌جا تغییر می‌کند؛ قاب‌بندی آن را می‌توانید اینجا تنظیم کنید.</p>
          : <label className={styles.field}>جایگزینی پوستر اصلی
            <input key={`poster-${event.revision}`} type="file" accept={IMAGE_FILE_ACCEPT} disabled={busy} onChange={event => pick(poster, event.target.files)} /></label>}
        <FramingControls src={original} frames={PHOTO_FRAMES.poster} framing={posterFraming} disabled={busy} alt={`پوستر ${event.title}`}
          onChange={next => { setPosterFraming(next); setSaved(false); }} />
        <PromptList frames={PHOTO_FRAMES.poster} />
      </section>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {saved && <p className={styles.success} role="status">عکس‌ها ذخیره شدند.</p>}
      <button className="button" disabled={busy || !dirty}>{busy ? "در حال ذخیره…" : "ذخیرهٔ عکس‌ها"}</button>
    </form>
  </>;
}
