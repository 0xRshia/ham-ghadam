import { database } from "@/db";
import { boundary, json, requireUser } from "@/lib/server";

export type EntryTicketRecord = {
  id: string;
  attendee_name: string;
  qr_code: string;
  issued_at: number;
};

export const GET = (req: Request) =>
  boundary(async () => {
    const user = await requireUser(req);
    const { results } = await database()
      .prepare(
        "SELECT id,attendee_name,qr_code,issued_at FROM entry_tickets WHERE phone=? ORDER BY issued_at DESC,id DESC",
      )
      .bind(user.phone)
      .all<EntryTicketRecord>();
    return json({ tickets: results });
  });
