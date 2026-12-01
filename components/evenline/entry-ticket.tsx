"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { useResource } from "@/hooks/use-resource";
import { Button, ErrorState, LoadingState } from "./primitives";
import styles from "./entry-ticket.module.css";

export type EntryTicket = {
  id: string;
  attendee_name: string;
  qr_code: string;
  issued_at: number;
};

const persianIssueDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function formatIssuedDate(timestamp: number) {
  return persianIssueDate.format(new Date(timestamp));
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("بارگذاری تصویر بلیت ممکن نشد."));
    image.src = src;
  });
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const ch of word) {
      if (line && context.measureText(line + ch).width > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function renderTicketPng(ticket: EntryTicket, qrDataUrl: string): Promise<Blob> {
  const width = 700;
  const height = 990;
  const scale = 2;
  const orange = "#ff8142";
  const ink = "#111827";
  const muted = "#525a68";
  const font = '"Darbareh", Tahoma, sans-serif';

  if (typeof document !== "undefined" && document.fonts) {
    await document.fonts.ready.catch(() => {});
  }

  const [symbol, wordmark, qrImage] = await Promise.all([
    loadImage("/brand/hamghadam-logo-white-on-orange.png"),
    loadImage("/brand/hamghadam-wordmark.svg"),
    loadImage(qrDataUrl),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("ساخت تصویر بلیت در این مرورگر در دسترس نیست.");

  ctx.scale(scale, scale);
  ctx.fillStyle = orange;
  ctx.fillRect(0, 0, width, height);

  ctx.beginPath();
  ctx.roundRect(34, 34, 632, 922, 25);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(546, 76, 68, 68, 16);
  ctx.clip();
  ctx.drawImage(symbol, 546, 76, 68, 68);
  ctx.restore();
  ctx.drawImage(wordmark, 417, 86, 116, 48);

  const print = (
    value: string,
    x: number,
    y: number,
    size: number,
    weight = 400,
    color = ink,
    align: CanvasTextAlign = "right",
  ) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.direction = "rtl";
    ctx.textBaseline = "middle";
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };

  print("بلیت ورود", 614, 214, 54, 700);
  print("نام شرکت‌کننده", 614, 285, 23, 400, muted);

  for (let size = 42; size >= 16; size -= 2) {
    ctx.font = `700 ${size}px ${font}`;
    const lines = wrapText(ctx, ticket.attendee_name, 526);
    const lineHeight = size * 1.48;
    if (lines.length * lineHeight <= 135 || size === 16) {
      lines.forEach((line, index) => print(line, 614, 304 + (index + 0.5) * lineHeight, size, 700));
      break;
    }
  }

  print("تاریخ صدور", 614, 470, 21, 400, muted);
  print(formatIssuedDate(ticket.issued_at), 86, 470, 23, 700, ink, "left");

  ctx.strokeStyle = "#c9cdd2";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(34, 530);
  ctx.lineTo(666, 530);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const x of [34, 666]) {
    ctx.beginPath();
    ctx.arc(x, 530, 17, 0, 2 * Math.PI);
    ctx.fillStyle = orange;
    ctx.fill();
  }

  const qrSize = 290;
  ctx.drawImage(qrImage, (width - qrSize) / 2, 560, qrSize, qrSize);
  print("این کد را هنگام ورود نشان دهید.", 350, 892, 25, 700, ink, "center");

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("ذخیرهٔ تصویر بلیت ممکن نشد."));
    }, "image/png");
  });
}

export function EntryTicketCard({ ticket }: { ticket: EntryTicket }) {
  const [qrUrl, setQrUrl] = useState<string>("");
  const [qrError, setQrError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let active = true;
    void import("qrcode")
      .then((module) =>
        module.default.toDataURL(ticket.qr_code, {
          width: 600,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#000000", light: "#ffffff" },
        }),
      )
      .then((url) => {
        if (active) {
          setQrError("");
          setQrUrl(url);
        }
      })
      .catch((error: Error) => {
        if (active) setQrError(error.message);
      });
    return () => {
      active = false;
    };
  }, [ticket.qr_code]);

  async function downloadTicket() {
    if (!qrUrl || downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const blob = await renderTicketPng(ticket, qrUrl);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `hmghadam-ticket-${ticket.id.slice(0, 8)}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError((error as Error).message || "ذخیرهٔ بلیت انجام نشد.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className={styles.stack}>
      <article className={styles.frame} aria-label={`بلیت ورود ${ticket.attendee_name}`}>
        <div className={styles.card}>
          <div className={styles.brand}>
            <img className={styles.logoMark} src="/brand/hamghadam-logo-white-on-orange.png" alt="" width={38} height={38} />
            <img className={styles.wordmark} src="/brand/hamghadam-wordmark.svg" alt="هم‌قدم" height={26} />
          </div>
          <h2 className={styles.title}>بلیت ورود</h2>
          <p className={styles.fieldLabel}>نام شرکت‌کننده</p>
          <p className={styles.attendeeName}>{ticket.attendee_name}</p>
          <div className={styles.metaRow}>
            <span className={styles.metaLabel}>تاریخ صدور</span>
            <time className={styles.metaValue} dateTime={new Date(ticket.issued_at).toISOString()}>
              {formatIssuedDate(ticket.issued_at)}
            </time>
          </div>
          <div className={styles.divider} aria-hidden="true" />
          <div className={styles.qrWrap}>
            {qrUrl ? (
              <img
                className={styles.qrImage}
                src={qrUrl}
                width={204}
                height={204}
                alt={`کد QR بلیت ورود ${ticket.attendee_name}`}
              />
            ) : qrError ? (
              <ErrorState message={qrError} />
            ) : (
              <LoadingState />
            )}
          </div>
          <p className={styles.instruction}>این کد را هنگام ورود نشان دهید.</p>
        </div>
      </article>
      {qrUrl && (
        <div className={styles.actions}>
          <Button variant="secondary" disabled={downloading} aria-busy={downloading} onClick={() => void downloadTicket()}>
            <Download className={styles.downloadIcon} size={18} aria-hidden="true" />
            {downloading ? "در حال آماده‌سازی…" : "ذخیرهٔ تصویر بلیت"}
          </Button>
        </div>
      )}
      {downloadError && <ErrorState message={downloadError} />}
    </div>
  );
}

export function EntryTicketCollection({ tickets }: { tickets: EntryTicket[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const current = tickets[selectedIndex] ?? tickets[0];
  if (!current) return null;
  return (
    <div className={styles.stack}>
      {tickets.length > 1 && (
        <div className={styles.selector} role="group" aria-label="انتخاب بلیت ورود">
          {tickets.map((ticket, index) => (
            <button
              key={ticket.id}
              type="button"
              className={styles.selectorButton}
              aria-pressed={index === selectedIndex}
              onClick={() => setSelectedIndex(index)}
            >
              {ticket.attendee_name}
            </button>
          ))}
        </div>
      )}
      <EntryTicketCard key={current.id} ticket={current} />
    </div>
  );
}

export function ProfileEntryTickets() {
  const resource = useResource<{ tickets: EntryTicket[] }>("/api/account/entry-tickets");
  if (resource.loading || resource.error || !resource.data?.tickets.length) return null;
  return (
    <section className={styles.section} aria-label="بلیت ورود">
      <div className={styles.sectionHeader}>
        <h3>بلیت ورود</h3>
        <AppLink className={styles.sectionLink} href="/account/ticket">
          نمایش تمام‌صفحه
        </AppLink>
      </div>
      <EntryTicketCollection tickets={resource.data.tickets} />
    </section>
  );
}

export function EntryTicketBody({ empty }: { empty: React.ReactNode }) {
  const resource = useResource<{ tickets: EntryTicket[] }>("/api/account/entry-tickets");
  if (resource.loading) return <LoadingState />;
  if (resource.error || !resource.data) return <ErrorState message={resource.error} retry={resource.reload} />;
  if (!resource.data.tickets.length) return empty;
  return (
    <div className={styles.pageBody}>
      <EntryTicketCollection tickets={resource.data.tickets} />
    </div>
  );
}
