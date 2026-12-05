import { database } from "@/db";
import { categoryCopy } from "@/locales/fa";
import { ApiError } from "@/lib/server";
import { digits, type EventCategory } from "@/lib/types";

const builtInCategories = categoryCopy.filter(category => category.id !== "all");

function categoryKey(label: string) {
  return digits(label.normalize("NFKC")).replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/[\s\u200C]+/gu, "").toLocaleLowerCase("fa");
}

export async function listEventCategories(): Promise<EventCategory[]> {
  const { results } = await database().prepare(
    "SELECT id,label FROM event_categories ORDER BY created_at,id",
  ).all<EventCategory>();
  return [...builtInCategories, ...results];
}

export async function createEventCategory(value: unknown): Promise<EventCategory> {
  const label = typeof value === "string" ? value.trim().replace(/\p{Zs}+/gu, " ") : "";
  if (label.length > 60 || !/[\p{L}\p{N}]/u.test(label) ||
      /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(label.replaceAll("\u200C", ""))) {
    throw new ApiError(400, "نام دسته‌بندی را بین ۱ تا ۶۰ نویسه وارد کنید.");
  }
  const key = categoryKey(label);
  const duplicate = "این دسته‌بندی از قبل وجود دارد.";
  if (categoryCopy.some(category => categoryKey(category.label) === key)) throw new ApiError(409, duplicate);
  const category = await database().prepare(
    "INSERT INTO event_categories(id,label,label_key,created_at) VALUES(?,?,?,?) ON CONFLICT(label_key) DO NOTHING RETURNING id,label",
  ).bind(crypto.randomUUID(), label, key, Date.now()).first<EventCategory>();
  if (!category) throw new ApiError(409, duplicate);
  return category;
}
