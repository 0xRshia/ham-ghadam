import type { EventItem } from "./types";
import { googleMapsUrl } from "./google-maps";

// Fixed dates let this staging batch age out without renewing it on deployments.
export function discoverySamples(now: number): EventItem[] {
  const rows = [
    ["workshop", "کارگاه سفال و رنگ", "art", "خیابان ویلا", 35.7052, 51.4154],
    ["idea1", "نمایشگاه پوسترهای شهر", "art", "کریم‌خان", 35.7143, 51.4193],
    ["type0", "عصر موسیقی آکوستیک", "music", "ونک", 35.7581, 51.4102],
    ["type2", "سینمای کوتاه؛ قصه‌های زمستان", "art", "تجریش", 35.8045, 51.4337],
    ["type1", "طراحی با آبرنگ", "art", "پارک لاله", 35.7123, 51.3905],
    ["type3", "نشست کتاب‌خوانی", "books", "انقلاب", 35.7012, 51.3932],
    ["type6", "شب بازی‌های رومیزی", "games", "وصال", 35.7022, 51.4009],
    ["type5", "از دانه تا فنجان قهوه", "coffee", "پارک ساعی", 35.7338, 51.4103],
    ["type7", "شهرگردی در بافت تاریخی تهران", "uncategorized", "میدان مشق", 35.6887, 51.4154],
    ["type4", "دویدن گروهی در پارک", "sports", "پارک ملت", 35.7784, 51.4107],
  ] as const;
  return rows.map(([art, title, category, area, lat, lng], index) => {
    const start = Date.UTC(2026, 11, 26 + index, 15, 30);
    const image = `/webapp-v16/assets/${art}.webp`;
    return {
      id: `temp-discovery-202612-${art}`, host_id: null, title: `[نمونه] ${title}`, category,
      description: "این رویداد فقط برای آزمایش جست‌وجو و نقشه است و برگزار نمی‌شود.",
      venue: `مکان آزمایشی در ${area}`, address: area, city: "تهران", lat, lng, maps_url: googleMapsUrl(lat, lng),
      image, thumbnail: image, starts_at: start, ends_at: start + 7200000, registration_ends_at: null,
      price: 0, capacity: null, remaining: null, attendees: 0, published: 1, sample: 1, created_at: now,
    };
  });
}

// Explicitly requested sample Tehran events. Times are fixed when first seeded in the database.
export function sampleEvents(now = Date.now()): EventItem[] {
  const start = new Date(now);
  start.setUTCHours(15, 30, 0, 0);
  start.setUTCDate(start.getUTCDate() + 1);
  const rows = [
    [
      "jazz",
      "یک عصر، قهوه و موسیقی زنده",
      "music",
      "کافه سام",
      "ونک، خیابان خدامی",
      35.7581,
      51.4102,
      280000,
      35,
      "cafe",
      "با یک فنجان قهوه و اجرای زندهٔ موسیقی آکوستیک، چند ساعت از شلوغی شهر فاصله بگیریم. ورود از نیم ساعت پیش از شروع برنامه امکان‌پذیر است.",
    ],
    [
      "pottery",
      "دست‌ها در گِل، ذهن در آرامش",
      "art",
      "کافه حیاط شماره ۶۵",
      "خیابان ویلا، خیابان سمیه",
      35.7052,
      51.4154,
      450000,
      12,
      "pottery",
      "یک کارگاه مقدماتی سفال با دست؛ از آشنایی با گل تا ساخت اولین فنجان. ابزار و مواد اولیه در هزینهٔ بلیت گنجانده شده و تجربهٔ قبلی لازم نیست.",
    ],
    [
      "books",
      "یک کتاب، چند نگاه تازه",
      "books",
      "کافه کتاب ثالث",
      "کریم‌خان زند، بین ایرانشهر و ماهشهر",
      35.7143,
      51.4193,
      0,
      24,
      "books",
      "دورهمی دوستانه برای حرف زدن دربارهٔ کتاب‌هایی که دوست داشته‌ایم. کتاب مورد علاقه‌تان را همراه بیاورید؛ شنونده بودن هم خوشایند است. سفارش کافه اختیاری و جداگانه است.",
    ],
    [
      "games",
      "امشب، نوبت بازی ماست",
      "games",
      "کافه برد",
      "خیابان انقلاب، خیابان وصال شیرازی",
      35.7022,
      51.4009,
      150000,
      30,
      "games",
      "از بازی‌های ساده شروع می‌کنیم و با راهنمای بازی، یک دورهمی پر از خنده می‌سازیم. تنها یا با دوستانتان بیایید؛ برای همه یک صندلی هست.",
    ],
    [
      "coffee",
      "از دانه تا فنجان؛ تجربهٔ قهوه",
      "coffee",
      "کافه لمیز",
      "خیابان ولیعصر، نزدیک پارک ساعی",
      35.7338,
      51.4103,
      320000,
      16,
      "cafe",
      "آشنایی با عطر و طعم قهوه و تمرین یک روش دم‌آوری دستی در جمعی کوچک. چشیدن قهوه‌ها بخشی از کارگاه است.",
    ],
    [
      "talk",
      "عصرانه و قصه‌های تهران",
      "books",
      "کافه نادری",
      "خیابان جمهوری، نرسیده به چهارراه استانبول",
      35.6957,
      51.4154,
      0,
      null,
      "books",
      "یک نشست صمیمی دربارهٔ خاطره‌ها و قصه‌های محله‌های تهران. شرکت برای همه آزاد است؛ برای برنامه‌ریزی بهتر میزبان، ثبت‌نام کنید.",
    ],
  ] as const;
  return rows.map((x, i) => ({
    id: x[0],
    host_id: "sample-host",
    title: x[1],
    category: x[2],
    venue: x[3],
    address: x[4],
    city: "تهران",
    lat: x[5],
    lng: x[6],
    maps_url: googleMapsUrl(x[5], x[6]),
    price: x[7],
    capacity: x[8],
    image: `/images/${x[9]}.jpg`,
    thumbnail: `/images/${x[9]}.jpg`,
    description: x[10],
    starts_at: +start + i * 86400000,
    ends_at: +start + i * 86400000 + 7200000,
    registration_ends_at: +start + (i - 1) * 86400000,
    published: 1,
    sample: 1,
    created_at: now,
    remaining: x[8],
    attendees: 0,
  }));
}
