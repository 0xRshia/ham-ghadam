"use client";
import { useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { ResponsiveImage } from "@/components/ui/responsive-image";

/** The whole original photo at its own proportions, with margins and zoom. */
export function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);
  return <div className="el-photo-viewer" role="dialog" aria-modal="true" aria-label={alt}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="el-photo-viewer-actions">
      <button ref={closeRef} className="el-icon-button" type="button" aria-label="بستن" onClick={onClose}><X size={22} aria-hidden="true" /></button>
      <button className="el-icon-button" type="button" aria-label={zoomed ? "کوچک‌نمایی" : "بزرگ‌نمایی"} aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>
        {zoomed ? <ZoomOut size={22} aria-hidden="true" /> : <ZoomIn size={22} aria-hidden="true" />}
      </button>
    </div>
    <div className={`el-photo-viewer-stage${zoomed ? " el-photo-viewer-zoomed" : ""}`}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <ResponsiveImage poster src={src} alt={alt} sizes={zoomed ? "250vw" : "100vw"} priority
        onDoubleClick={() => setZoomed(value => !value)} />
    </div>
  </div>;
}
