export const banners = {
  evening: "قرار دونفره", iranian: "شام ایرانی", pizza: "پیتزا", burger: "برگر",
  coffee: "کافه", games: "بازی", art: "هنر", music: "موسیقی", books: "کتاب",
};
export type Banner = keyof typeof banners;
export const bannerUrl = (key: Banner) => `/banners/squirrel/${key}.webp`;
export type PlanStop =
  | { kind: "activity"; name: string }
  | { kind: "venue" | "event"; id: string; name: string; detail: string };
export type PlanSummary = {
  id: string; name: string; startsAt: number; banner: Banner; cancelledAt: number | null;
  status: "host" | "accepted" | "declined" | "invited";
};
export type DatePlan = PlanSummary & {
  description: string; host: string; stops: PlanStop[]; inviteToken?: string; attendees: string[]; serverNow: number;
};
export type PlanFeed = { plans: PlanSummary[]; serverNow: number };
export const planStatus = { host: "میزبان", invited: "دعوت شده‌اید", accepted: "می‌آیم", declined: "نمی‌آیم" };
export const invitationStorageKey = "hmghadam:date-invitation";
export const planChange = "hmghadam:plans-changed";
export const reminderWindow = 24 * 60 * 60 * 1000;

export function showReminder(plan: PlanSummary, now: number) {
  return (plan.status === "host" || plan.status === "accepted") && !plan.cancelledAt
    && plan.startsAt > now && plan.startsAt - now <= reminderWindow;
}
