"use client";
import { useEffect, useState } from "react";
import { ImageIcon, CalendarDays, Clock, Download, Share2, Lightbulb, MoreVertical } from "lucide-react";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { useResource } from "@/hooks/use-resource";
import { TicketList } from "./ticket-list";
import { api } from "@/lib/client";
import { date, clock, fa, type Reservation } from "@/lib/types";
import type { TicketDownloadResponse } from "@/lib/ticket-types";
import { copy } from "@/locales/fa";
import { Header, Button, ErrorState, LoadingState } from "./primitives";
import { AccountGate, EmptyContent } from "./community";
import { FigmaIcon } from "./source-icon";
import { TicketBarcode } from "./ticket-barcode";
import { ConfirmSheet } from "./confirm-sheet";

export function TicketsPage() {
  return <main className="el-tickets-page">
    <Header title={copy.myOrders} back="/account" />
    <AccountGate next="/reservations"><TicketList /></AccountGate>
  </main>;
}

export function TicketPage({ id, qr = false }: { id: string; qr?: boolean }) {
  return <main className={`el-ticket-page${qr ? " el-ticket-qr-page" : ""}`}><Header title={qr?copy.entryCode:copy.ticketDetail} back={qr?`/reservations/${id}`:"/reservations"} actions={qr ? <details className="el-qr-menu"><summary aria-label={copy.ticketActions}><MoreVertical size={22} aria-hidden="true" /></summary><div><AppLink href={`/reservations/${encodeURIComponent(id)}`}>{copy.ticketDetail}</AppLink><TicketDownloadButton reservationId={id}/></div></details> : undefined}/><AccountGate><TicketContent id={id} qr={qr}/></AccountGate></main>;
}
function TicketContent({ id, qr }: { id: string; qr: boolean }) {
  const resource=useResource<{reservation:Reservation;items:{tier_name:string;quantity:number;unit_price:number}[];serverNow:number}>(`/api/reservations/${encodeURIComponent(id)}`);
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [cancelling,setCancelling]=useState(false);const navigate=useAppNavigate();
  const hold = resource.data?.reservation.status === "hold" ? resource.data.reservation : null;
  const now = useDeadlineClock(hold?.expires_at ?? undefined, 60000, resource.data?.serverNow);
  if(resource.loading)return <LoadingState/>;
  if(!resource.data)return <ErrorState message={resource.error} retry={resource.reload}/>;
  const {reservation}=resource.data;
  async function action(action:string){setBusy(true);setError("");try{const result=await api<{paymentUrl?:string}>(`/api/reservations/${id}`,{action});if(result.paymentUrl)window.location.assign(result.paymentUrl);else resource.reload();}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
  if (reservation.status !== "confirmed") {
    const active = hold && (hold.expires_at ?? 0) > (now ?? resource.data.serverNow);
    const message = hold ? (active ? copy.bookingPending : copy.expired)
      : reservation.status === "paid_unfulfilled" ? copy.paymentFollowup : copy.cancelled;
    return <div className="el-checkout-content">
      <h2>{reservation.title}</h2><p>{message}</p>
      {active && <Button disabled={busy} onClick={() => void action("retry")}>{copy.retryPayment}</Button>}
      {["hold", "paid_unfulfilled", "failed"].includes(reservation.status) &&
        <Button disabled={busy} variant="secondary" onClick={() => void action("verify")}>{copy.checkPayment}</Button>}
      {error && <ErrorState message={error} />}
    </div>;
  }
  return <div className="el-ticket-content">
    {qr?<TicketQr key={reservation.id} reservation={reservation}/>:<><div className="el-ticket-paper"><div className="el-ticket-photo">{reservation.image?<img src={reservation.image} alt=""/>:<span className="el-event-placeholder" aria-hidden="true"><ImageIcon size={32}/></span>}</div><div className="el-ticket-stub"><h2>{reservation.title}</h2><dl><div><dt>{copy.dates}</dt><dd>{date(reservation.starts_at)}</dd></div><div><dt>{copy.time}</dt><dd>{clock(reservation.starts_at)}</dd></div><div><dt>{copy.venue}</dt><dd>{reservation.venue}</dd></div><div><dt>{copy.quantity}</dt><dd>{fa(reservation.quantity)}</dd></div></dl><TicketBarcode value={reservation.id}/></div></div><div className="el-ticket-buttons"><TicketDownloadButton reservationId={id}/><Button variant="secondary" onClick={()=>navigate(`/reservations/${id}/qr`)}><FigmaIcon screen={40} name="bx:qr"/>{copy.showCode}</Button></div></>}
    {!qr&&<><AppLink className="el-text-action" href={`/account/receipt?id=${encodeURIComponent(id)}`}>{copy.viewReceipt}</AppLink>{reservation.total===0&&reservation.starts_at>resource.data.serverNow&&<Button variant="secondary" disabled={busy} onClick={()=>setCancelling(true)}>{copy.cancelBooking}</Button>}{error&&<ErrorState message={error}/>}<ConfirmSheet open={cancelling} title={copy.cancelBookingConfirm} action={copy.cancelBooking} busy={busy} onClose={()=>setCancelling(false)} onConfirm={()=>void action("cancel").finally(()=>setCancelling(false))}/></>}
  </div>;
}
function TicketDownloadButton({ reservationId }: { reservationId: string }) {
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  return <div><Button disabled={busy} variant="secondary" onClick={async()=>{setBusy(true);setError("");try{const [data,module]=await Promise.all([api<TicketDownloadResponse>(`/api/reservations/${reservationId}/tickets`),import("@/lib/ticket-pdf")]);const blob=await module.createTicketPdf(data);const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`hmghadam-${reservationId}.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){setError((error as Error).message);}finally{setBusy(false);}}}><FigmaIcon screen={40} name="frame"/>{copy.download}</Button>{error&&<p role="alert">{error}</p>}</div>;
}
function TicketQr({ reservation }: { reservation: Reservation }) {
  const resource = useResource<TicketDownloadResponse>("/api/reservations/" + encodeURIComponent(reservation.id) + "/tickets");
  const [selected, setSelected] = useState(0);
  const [code, setCode] = useState<{ id: string; url: string } | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sharing, setSharing] = useState(false);
  const ticket = resource.data?.tickets[selected];
  useEffect(() => {
    if (!ticket) return;
    let active = true;
    void import("qrcode").then(module => module.default.toDataURL(ticket.qr, { width: 600, margin: 4, errorCorrectionLevel: "M" }))
      .then(url => { if (active) setCode({ id: ticket.id, url }); })
      .catch((error: Error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [ticket]);
  if (resource.loading) return <LoadingState />;
  if (resource.error) return <ErrorState message={resource.error} retry={resource.reload} />;
  if (!resource.data?.tickets.length) return <EmptyContent title={copy.noTickets} />;
  const ready = !!ticket && code?.id === ticket.id;
  async function shareCode() {
    if (!ticket || !code || !ready || sharing) return;
    setSharing(true); setError(""); setMessage("");
    try {
      const raw = atob(code.url.split(",")[1]);
      const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
      const file = new File([bytes], "hmghadam-ticket-" + ticket.ordinal + ".png", { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: reservation.title });
      else { await navigator.clipboard.writeText(ticket.qr); setMessage(copy.codeCopied); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setError(copy.shareError);
    } finally { setSharing(false); }
  }
  return <>
    <div className="el-qr-card">
      <div className="el-qr-event">
        {reservation.image && failedImage !== reservation.image ? <img src={reservation.image} alt="" onError={() => setFailedImage(reservation.image)} /> : <span className="el-qr-event-placeholder"><ImageIcon size={24} aria-hidden="true" /></span>}
        <div><h2>{reservation.title}</h2><p><span><CalendarDays size={12} aria-hidden="true" />{date(reservation.starts_at)}</span><span><Clock size={12} aria-hidden="true" />{clock(reservation.starts_at)}</span></p></div>
      </div>
      {resource.data.tickets.length > 1 && <label className="el-qr-ticket-selector"><span>{copy.chooseTicket}</span><select value={selected} onChange={event => { setSelected(Number(event.target.value)); setMessage(""); setError(""); }}>{resource.data.tickets.map((ticket, index) => <option key={ticket.id} value={index}>{copy.ticketNumber} {fa(ticket.ordinal)}</option>)}</select></label>}
      <div className="el-qr-code" dir="ltr">{ready ? <img src={code!.url} width={200} height={200} alt={copy.entryCode + "؛ " + copy.ticketNumber + " " + fa(ticket.ordinal)} /> : error ? null : <LoadingState />}</div>
      {ticket?.checked_in_at && <p className="el-qr-checked" role="status">{copy.checkedIn}</p>}
    </div>
    <div className="el-qr-hint"><span className="el-qr-hint-icon"><Lightbulb size={22} fill="currentColor" aria-hidden="true" /></span><p>{copy.scanInstruction}</p></div>
    <div className="el-ticket-buttons el-qr-actions">
      {ready && <><a className="el-button el-button-primary" href={code!.url} download={"hmghadam-qr-" + ticket.ordinal + ".png"}><Download size={18} aria-hidden="true" />{copy.downloadCode}</a><Button variant="secondary" disabled={sharing} aria-busy={sharing} onClick={() => void shareCode()}><Share2 size={18} aria-hidden="true" />{copy.shareCode}</Button></>}
    </div>
    {message && <p role="status">{message}</p>}{error && <ErrorState message={error} />}
  </>;
}
