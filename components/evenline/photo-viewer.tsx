"use client";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { copy } from "@/locales/fa";

/** The whole original photo at its own proportions, with margins and zoom. */
export function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const previousTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const current = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    current?.showModal();
    return () => {
      current?.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  useLayoutEffect(() => {
    if (!zoom || !stage.current || !image.current) return;
    // Centre the tapped point. Relative offsets also work with negative RTL scrollLeft.
    const frame = stage.current.getBoundingClientRect();
    const photo = image.current.getBoundingClientRect();
    stage.current.scrollBy(photo.left + photo.width * zoom.x - frame.left - frame.width / 2,
      photo.top + photo.height * zoom.y - frame.top - frame.height / 2);
  }, [zoom]);

  function tap(event: MouseEvent<HTMLImageElement>) {
    // Touch browsers do not all dispatch dblclick. Two clicks also cover mouse input.
    const { timeStamp: time, clientX: x, clientY: y } = event;
    const previous = previousTap.current;
    if (!previous || time - previous.time > 350 || Math.hypot(x - previous.x, y - previous.y) > 28) {
      previousTap.current = { time, x, y };
      return;
    }
    previousTap.current = null;
    const bounds = event.currentTarget.getBoundingClientRect();
    setZoom(zoom ? null : { x: (x - bounds.left) / bounds.width, y: (y - bounds.top) / bounds.height });
  }

  return <dialog ref={dialog} className="el-photo-viewer" aria-label={alt}
    onClose={event => { if (!event.currentTarget.open) onClose(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      }
    }}>
    <div className="el-photo-viewer-actions">
      <button className="el-icon-button" type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
      <button className="el-icon-button" type="button" aria-label={zoom ? copy.mapZoomOut : copy.mapZoomIn} aria-pressed={!!zoom}
        onClick={() => { previousTap.current = null; setZoom(zoom ? null : { x: 0.5, y: 0.5 }); }}>
        {zoom ? <ZoomOut size={22} aria-hidden="true" /> : <ZoomIn size={22} aria-hidden="true" />}
      </button>
    </div>
    <div ref={stage} className={`el-photo-viewer-stage${zoom ? " el-photo-viewer-zoomed" : ""}`} tabIndex={zoom ? 0 : -1}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      {/* The viewer opens on demand and needs the original resolution and transparent margins. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} src={src} alt={alt} draggable={false} onClick={tap} />
    </div>
  </dialog>;
}
