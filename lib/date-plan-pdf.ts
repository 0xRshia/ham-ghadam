import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import { bannerUrl, type DatePlan } from "./date-plans";
import { drawText, wrappedLines } from "./pdf-text";
import { clock, date, fa } from "./types";

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export async function planCard(plan: DatePlan, invite?: string) {
  const [logo, banner, fonts] = await Promise.all([
    loadImage("/brand/hamghadam-logo-orange-on-white.png"),
    loadImage(bannerUrl(plan.banner)),
    document.fonts.load('500 26px "Darbareh"', plan.name + "هم‌قدم"),
  ]);
  if (!fonts.length) throw new Error("قلم فارسی بارگیری نشد.");
  const pdf = await PDFDocument.create();
  pdf.setTitle(plan.name);
  pdf.setAuthor("هم‌قدم");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("مرورگر از ساخت کارت پشتیبانی نمی‌کند.");
  canvas.width = 1680;
  canvas.height = 2376;
  ctx.scale(2, 2);
  const ink = "#123340";
  let y = 0;
  function header() {
    ctx!.fillStyle = "#fff";
    ctx!.fillRect(0, 0, 840, 1188);
    ctx!.drawImage(logo, 46, 22, 76, 76);
    drawText(ctx!, "دعوت‌نامهٔ هم‌قدم", 784, 40, 28, ink, 600);
    y = 114;
  }
  async function finishPage() {
    const page = pdf.addPage([420, 594]);
    page.drawImage(await pdf.embedPng(canvas.toDataURL("image/png")), { x: 0, y: 0, width: 420, height: 594 });
  }
  async function block(value: string, size = 23, weight = 400, color = ink) {
    for (const paragraph of value.split(/\r?\n+/)) {
      for (const line of wrappedLines(ctx!, paragraph, 720, size, weight)) {
        if (y + size * 1.65 > 1138) { await finishPage(); header(); }
        drawText(ctx!, line, 784, y, size, color, weight);
        y += size * 1.65;
      }
    }
    y += 12;
  }
  header();
  ctx.drawImage(banner, 56, y, 728, 291);
  drawText(ctx, "دیت نایت", 748, y + 116, 46, "#ffffff", 600);
  y += 320;
  await block(plan.name, 37, 600);
  await block(`${date(plan.startsAt, true)}، ساعت ${clock(plan.startsAt)} به وقت تهران`, 25, 600, "#974316");
  await block(`میزبان  ${plan.host || "کاربر هم‌قدم"}`, 24, 500);
  await block(plan.description);
  for (const [index, stop] of plan.stops.entries()) {
    await block(`${fa(index + 1)}. ${stop.name}`, 24, 600);
    if (stop.kind !== "activity" && stop.detail) await block(stop.detail, 20, 400, "#445964");
  }
  if (invite) {
    if (y > 930) { await finishPage(); header(); }
    const qr = document.createElement("canvas");
    await QRCode.toCanvas(qr, invite, { width: 480, margin: 4, errorCorrectionLevel: "M" });
    ctx.drawImage(qr, 48, y, 200, 200);
    drawText(ctx, "برای پاسخ به دعوت، کد را اسکن کنید.", 784, y + 76, 24, ink, 500);
  }
  await finishPage();
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}
