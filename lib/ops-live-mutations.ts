import { database } from "@/db";
import { createEventCategory, listEventCategories } from "@/lib/event-categories";
import { editRevision, fastEvent, fastOrganizers, saveFastEvent } from "@/lib/fast-events";
import { normalizeInstagramProfile } from "@/lib/instagram-profile";
import { ApiError, isAdmin, isHost, phoneNumber } from "@/lib/server";
import { faContent } from "@/locales/domain-fa";
import { fastCopy } from "@/locales/fast-fa";

const persianDateFormat = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
});
const tehranClockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function toPersianDate(ms: number) {
  const parts = persianDateFormat.formatToParts(ms);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value ?? "").join("/");
}

function toTehranClock(ms: number) {
  return tehranClockFormat.format(ms);
}

function gregorianDateToPersian(dateStr: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const ms = Date.parse(`${dateStr}T12:00:00+03:30`);
  if (!Number.isFinite(ms)) return "";
  return toPersianDate(ms);
}

function tehranDayString(ms: number | null) {
  if (!ms) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", calendar: "gregory", numberingSystem: "latn",
  }).format(ms);
}

export async function getOpsEventDetail(id: string) {
  const [event, categories, organizers] = await Promise.all([
    fastEvent(id),
    listEventCategories(),
    fastOrganizers(),
  ]);
  return {
    event: {
      id: event.id,
      title: event.title,
      description: event.description,
      category: event.category,
      venue: event.venue,
      address: event.address,
      city: event.city,
      maps_url: event.maps_url ?? "",
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      startDate: tehranDayString(event.starts_at),
      startTime: event.starts_at ? toTehranClock(event.starts_at) : "",
      endDate: tehranDayString(event.ends_at),
      endTime: event.ends_at ? toTehranClock(event.ends_at) : "",
      price: event.price,
      original_price: event.original_price,
      capacity: event.capacity,
      external_booking_url: event.external_booking_url ?? "",
      instagram_url: event.instagram_url ?? "",
      organizer_id: event.organizer_id ?? event.host_id ?? "",
      organizer_name: event.organizer_name ?? "",
      image: event.image ?? "",
      published: Boolean(event.published),
      revision: event.revision,
      sheet_managed: Boolean(event.sheet_managed),
      hasReservations: Boolean(event.hasReservations),
      canDelete: Boolean(event.canDelete),
    },
    categories,
    organizers,
  };
}

async function buildFastEventPayload(data: Record<string, unknown>, existing?: Awaited<ReturnType<typeof fastEvent>>) {
  if (existing?.sheet_managed) {
    return {
      revision: data.revision ?? existing.revision,
      category: data.category ?? existing.category,
      price: data.price !== undefined ? String(data.price) : String(existing.price),
      original_price: data.original_price === "" || data.original_price === null ? null : data.original_price !== undefined ? String(data.original_price) : existing.original_price === null ? null : String(existing.original_price),
      external_booking_url: data.external_booking_url !== undefined ? String(data.external_booking_url ?? "") : (existing.external_booking_url ?? ""),
    };
  }

  const startDateRaw = typeof data.startDate === "string" ? data.startDate.trim() : "";
  const endDateRaw = typeof data.endDate === "string" ? data.endDate.trim() : startDateRaw;
  const startTimeRaw = typeof data.startTime === "string" && /^\d{2}:\d{2}$/.test(data.startTime.trim()) ? data.startTime.trim() : "18:00";
  const endTimeRaw = typeof data.endTime === "string" && /^\d{2}:\d{2}$/.test(data.endTime.trim()) ? data.endTime.trim() : "20:00";

  const persianStart = startDateRaw ? gregorianDateToPersian(startDateRaw) : (existing?.starts_at ? toPersianDate(existing.starts_at) : "");
  const persianEnd = endDateRaw ? gregorianDateToPersian(endDateRaw) : (existing?.ends_at ? toPersianDate(existing.ends_at) : persianStart);

  const organizerId = typeof data.organizer_id === "string" && data.organizer_id.trim() ? data.organizer_id.trim() : undefined;
  const organizerName = typeof data.organizer_name === "string" && data.organizer_name.trim() ? data.organizer_name.trim() : undefined;

  const payload: Record<string, unknown> = {
    title: data.title ?? existing?.title ?? "",
    description: data.description ?? existing?.description ?? "",
    category: data.category ?? existing?.category ?? "",
    venue: data.venue ?? existing?.venue ?? "",
    address: data.address ?? existing?.address ?? "",
    city: data.city ?? existing?.city ?? "تهران",
    maps_url: data.maps_url !== undefined ? String(data.maps_url ?? "") : (existing?.maps_url ?? ""),
    date: persianStart,
    time: startDateRaw ? startTimeRaw : (existing?.starts_at ? toTehranClock(existing.starts_at) : startTimeRaw),
    endDate: persianEnd,
    endTime: endDateRaw ? endTimeRaw : (existing?.ends_at ? toTehranClock(existing.ends_at) : endTimeRaw),
    registrationDate: existing?.registration_ends_at ? toPersianDate(existing.registration_ends_at) : null,
    registrationTime: existing?.registration_ends_at ? toTehranClock(existing.registration_ends_at) : null,
    price: data.price !== undefined && data.price !== "" ? String(data.price) : String(existing?.price ?? 0),
    original_price: data.original_price === "" || data.original_price === null ? null : data.original_price !== undefined ? String(data.original_price) : (existing?.original_price ?? null),
    capacity: data.capacity === "" || data.capacity === null ? null : data.capacity !== undefined ? String(data.capacity) : (existing?.capacity ?? null),
    external_booking_url: data.external_booking_url !== undefined ? String(data.external_booking_url ?? "") : (existing?.external_booking_url ?? ""),
    instagram_url: data.instagram_url !== undefined ? String(data.instagram_url ?? "") : (existing?.instagram_url ?? ""),
    published: typeof data.published === "boolean" ? data.published : Boolean(existing?.published),
  };

  if (existing) payload.revision = data.revision ?? existing.revision;
  if (organizerId) {
    const org = await database().prepare("SELECT id, name, user_id FROM organizers WHERE id=?").bind(organizerId)
      .first<{ id: string; name: string; user_id: string | null }>();
    if (org?.user_id) {
      payload.host_id = org.user_id;
      payload.organizer_name = null;
    } else if (org) {
      payload.host_id = null;
      payload.organizer_name = org.name;
    } else {
      payload.host_id = null;
      payload.organizer_name = organizerName || "هم‌قدم";
    }
  } else if (organizerName) {
    payload.host_id = null;
    payload.organizer_name = organizerName;
  } else if (existing?.host_id) {
    payload.host_id = existing.host_id;
    payload.organizer_name = null;
  } else {
    payload.host_id = null;
    payload.organizer_name = existing?.organizer_name || "هم‌قدم";
  }

  return payload;
}

export async function createOpsEvent(data: Record<string, unknown>) {
  const payload = await buildFastEventPayload(data);
  const created = await saveFastEvent(payload, []);
  return created;
}

export async function updateOpsEvent(id: string, data: Record<string, unknown>) {
  const existing = await fastEvent(id);
  const payload = await buildFastEventPayload(data, existing);
  return saveFastEvent(payload, [], id);
}

export async function toggleOpsEventPublished(id: string, published: boolean, revisionValue: unknown) {
  const revision = editRevision(revisionValue);
  const existing = await fastEvent(id);
  if (existing.sheet_managed) {
    throw new ApiError(409, "انتشار این رویداد از شیت مدیریت می‌شود.");
  }
  const row = await database().prepare(
    "UPDATE events SET published=?,revision=revision+1 WHERE id=? AND revision=? RETURNING id",
  ).bind(published ? 1 : 0, id, revision).first();
  if (!row) throw new ApiError(409, fastCopy.conflict);
  return fastEvent(id);
}

export async function deleteOpsEvent(id: string, revisionValue: unknown) {
  const revision = editRevision(revisionValue);
  const event = await fastEvent(id);
  if (!event.canDelete) {
    throw new ApiError(409, event.sheet_managed ? "رویدادهای متصل به شیت از اینجا قابل حذف نیستند." : fastCopy.deleteBlocked);
  }
  const row = await database().prepare(
    `DELETE FROM events WHERE id=?1 AND revision=?2
     AND NOT EXISTS(SELECT 1 FROM reservations WHERE event_id=?1)
     AND NOT EXISTS(SELECT 1 FROM event_reviews WHERE event_id=?1) RETURNING id`,
  ).bind(id, revision).first();
  if (!row) throw new ApiError(409, fastCopy.conflict);
  return { deleted: true, title: event.title };
}

export async function createOpsCategory(label: unknown) {
  return createEventCategory(label);
}

export async function deleteOpsCategory(id: string) {
  const db = database();
  const category = await db.prepare("SELECT id, label FROM event_categories WHERE id=?").bind(id).first<{ id: string; label: string }>();
  if (!category) throw new ApiError(404, "دسته‌بندی دلخواه پیدا نشد (دسته‌بندی‌های پیش‌فرض قابل حذف نیستند).");
  const usage = await db.prepare("SELECT COUNT(*) total FROM events WHERE sample=0 AND (category=? OR category=?)")
    .bind(category.id, category.label).first<{ total: number }>();
  if ((usage?.total ?? 0) > 0) {
    throw new ApiError(409, "این دسته‌بندی در رویدادها استفاده شده است و ابتدا باید دسته‌بندی آن رویدادها تغییر کند.");
  }
  await db.prepare("DELETE FROM event_categories WHERE id=?").bind(id).run();
  return { deleted: true, label: category.label };
}

export async function getOpsUserDetail(id: string) {
  const db = database();
  const user = await db.prepare(`SELECT u.id, u.name, u.phone, u.created_at,
    COALESCE(p.city, '') city, COALESCE(p.bio, '') bio, COALESCE(p.onboarding_completed, 0) onboarding_completed,
    COALESCE(w.balance, 0) wallet_balance,
    (SELECT COUNT(*) FROM sessions s WHERE s.user_id=u.id AND s.expires_at>?) active_sessions
    FROM users u
    LEFT JOIN user_profiles p ON p.user_id=u.id
    LEFT JOIN wallets w ON w.user_id=u.id
    WHERE u.id=?`).bind(Date.now(), id).first<{
    id: string; name: string; phone: string; created_at: number;
    city: string; bio: string; onboarding_completed: number; wallet_balance: number; active_sessions: number;
  }>();
  if (!user) throw new ApiError(404, "کاربر پیدا نشد.");

  const [reservations, entryTickets, support] = await Promise.all([
    db.prepare(`SELECT r.id, e.title, r.quantity, r.total, r.status, r.created_at
      FROM reservations r JOIN events e ON e.id=r.event_id
      WHERE r.user_id=? AND e.sample=0 ORDER BY r.created_at DESC LIMIT 20`)
      .bind(id).all<{ id: string; title: string; quantity: number; total: number; status: string; created_at: number }>(),
    db.prepare("SELECT id, attendee_name, issued_at FROM entry_tickets WHERE phone=? ORDER BY issued_at DESC LIMIT 20")
      .bind(user.phone).all<{ id: string; attendee_name: string; issued_at: number }>(),
    db.prepare("SELECT id, subject, status, created_at FROM contact_messages WHERE user_id=? OR phone=? ORDER BY created_at DESC LIMIT 10")
      .bind(id, user.phone).all<{ id: string; subject: string; status: string; created_at: number }>(),
  ]);

  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      created_at: user.created_at,
      city: user.city,
      bio: user.bio,
      onboarding_completed: Boolean(user.onboarding_completed),
      wallet_balance: user.wallet_balance,
      active_sessions: user.active_sessions,
      isAdmin: isAdmin(user.phone),
      isHost: isHost(user.phone),
    },
    reservations: reservations.results,
    entryTickets: entryTickets.results,
    support: support.results,
  };
}

export async function updateOpsUser(id: string, data: Record<string, unknown>) {
  const db = database();
  const existing = await db.prepare("SELECT id, name, phone FROM users WHERE id=?").bind(id).first<{ id: string; name: string; phone: string }>();
  if (!existing) throw new ApiError(404, "کاربر پیدا نشد.");

  if (data.revokeSessions === true) {
    const result = await db.prepare("DELETE FROM sessions WHERE user_id=?").bind(id).run();
    return { revokedSessions: Number(result.meta?.changes ?? 0), name: existing.name || existing.phone };
  }

  const name = typeof data.name === "string" ? data.name.trim() : existing.name;
  if (name.length > 80) throw new ApiError(400, "نام کاربر نباید بیشتر از ۸۰ نویسه باشد.");
  const city = typeof data.city === "string" ? data.city.trim().slice(0, 60) : "";
  const bio = typeof data.bio === "string" ? data.bio.trim().slice(0, 500) : "";
  const onboarding = data.onboarding_completed === true ? 1 : 0;

  let nextPhone = existing.phone;
  if (typeof data.phone === "string" && data.phone.trim() && data.phone.trim() !== existing.phone) {
    nextPhone = phoneNumber(data.phone);
    const conflict = await db.prepare("SELECT id FROM users WHERE phone=? AND id<>?").bind(nextPhone, id).first();
    if (conflict) throw new ApiError(409, "این شمارهٔ همراه قبلاً برای کاربر دیگری ثبت شده است.");
  }

  const now = Date.now();
  await db.batch([
    db.prepare("UPDATE users SET name=?, phone=? WHERE id=?").bind(name, nextPhone, id),
    db.prepare(`INSERT INTO user_profiles(user_id, city, bio, onboarding_completed, updated_at)
      VALUES(?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET city=excluded.city, bio=excluded.bio, onboarding_completed=excluded.onboarding_completed, updated_at=excluded.updated_at`)
      .bind(id, city, bio, onboarding, now),
  ]);
  return getOpsUserDetail(id);
}

export async function getOpsSupportDetail(id: string) {
  const row = await database().prepare(
    "SELECT id, user_id, name, email, phone, subject, message, status, created_at, updated_at FROM contact_messages WHERE id=?",
  ).bind(id).first<{
    id: string; user_id: string | null; name: string; email: string | null; phone: string | null;
    subject: string; message: string; status: string; created_at: number; updated_at: number;
  }>();
  if (!row) throw new ApiError(404, faContent.messageNotFound);
  return { ticket: row };
}

export async function updateOpsSupportStatus(id: string, statusValue: unknown) {
  const status = String(statusValue ?? "");
  if (!["new", "in_progress", "resolved"].includes(status)) {
    throw new ApiError(400, faContent.invalidMessageStatus);
  }
  const row = await database().prepare(
    "UPDATE contact_messages SET status=?, updated_at=? WHERE id=? RETURNING id, subject, status",
  ).bind(status, Date.now(), id).first<{ id: string; subject: string; status: string }>();
  if (!row) throw new ApiError(404, faContent.messageNotFound);
  return row;
}

export async function getOpsHostDetail(id: string) {
  const row = await database().prepare(`SELECT o.id, o.name, o.instagram_handle, o.user_id,
    (SELECT COUNT(*) FROM events e WHERE e.sample=0 AND COALESCE(e.organizer_id, e.host_id)=o.id) events_count
    FROM organizers o WHERE o.id=?`).bind(id).first<{
    id: string; name: string; instagram_handle: string | null; user_id: string | null; events_count: number;
  }>();
  if (!row) throw new ApiError(404, "برگزارکننده پیدا نشد.");
  return { host: row };
}

export async function saveOpsHost(data: Record<string, unknown>, id?: string) {
  const db = database();
  const name = typeof data.name === "string" ? data.name.trim().replace(/\p{Zs}+/gu, " ") : "";
  if (!name || name.length > 80) throw new ApiError(400, "نام برگزارکننده را بین ۱ تا ۸۰ نویسه وارد کنید.");
  const rawInstagram = typeof data.instagram_handle === "string" ? data.instagram_handle.trim() : "";
  const instagramUrl = rawInstagram ? normalizeInstagramProfile(rawInstagram) : null;
  if (rawInstagram && !instagramUrl) throw new ApiError(400, "شناسهٔ اینستاگرام معتبر نیست.");
  const instagram = instagramUrl ? new URL(instagramUrl).pathname.replace(/^\/|\/$/g, "") : null;

  if (instagram) {
    const clash = await db.prepare("SELECT id FROM organizers WHERE instagram_handle=? AND id<>?").bind(instagram, id ?? "").first();
    if (clash) throw new ApiError(409, "این شناسهٔ اینستاگرام قبلاً برای برگزارکنندهٔ دیگری ثبت شده است.");
  }

  if (id) {
    const existing = await db.prepare("SELECT id FROM organizers WHERE id=?").bind(id).first();
    if (!existing) throw new ApiError(404, "برگزارکننده پیدا نشد.");
    await db.prepare("UPDATE organizers SET name=?, instagram_handle=? WHERE id=?").bind(name, instagram, id).run();
    return getOpsHostDetail(id);
  }
  const newId = crypto.randomUUID();
  await db.prepare("INSERT INTO organizers(id, name, instagram_handle, created_at) VALUES(?, ?, ?, ?)")
    .bind(newId, name, instagram, Date.now()).run();
  return getOpsHostDetail(newId);
}
