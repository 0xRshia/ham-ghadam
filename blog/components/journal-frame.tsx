import type { ReactNode } from "react";
import { assets } from "../lib/magazine";
import type { SiteSettings } from "../lib/types";
import { EnamadTrustSeal } from "./enamad-trust-seal";
import { Icon } from "./icon";

const defaultMenu = [
  { label: "خانه", href: "/" },
  { label: "مجله", href: "/blog" },
  { label: "کشف رویدادها", href: "https://web.hmghadam.app" },
];

export const journalStyles = ["landing", "phone-nav", "journal-covers", "journal-index", "article"];
export const initialTheme = `try {
  const saved = localStorage.getItem("hmghadam.landing.theme");
  document.documentElement.dataset.theme = ["dark","light"].includes(saved) ? saved :
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
} catch {}`;

export function JournalFrame({ children, reading, settings }: {
  children: ReactNode; reading: boolean; settings?: SiteSettings;
}) {
  const archive = settings ? "/blog" : "/magazine/";
  const logo = settings?.logoUrl && settings.logoUrl !== "/brand/hamghadam-wordmark.svg"
    ? settings.logoUrl : `${assets}/assets/logo.svg`;
  const custom = settings && (settings.navLinks.length !== defaultMenu.length || settings.navLinks.some(({ label, href }, i) =>
    label !== defaultMenu[i].label || (href === "https://web.hmghadam.app/" ? href.slice(0, -1) : href) !== defaultMenu[i].href));
  const links = custom ? settings.navLinks : [
    { href: "/", label: "شروع" }, { href: "/#discover", label: "دسته‌بندی‌ها" },
    { href: "/#experiences", label: "رویدادها" }, { href: "/#clubs", label: "دورهمی‌ها" },
    { href: archive, label: "مجله" },
  ];
  const app = settings?.ctaUrl || "https://web.hmghadam.app/";
  const cta = settings?.ctaLabel && settings.ctaLabel !== "کشف رویدادها" ? settings.ctaLabel : "ورود به وب‌اپ";
  return <div className={`journal ${reading ? "reading-page" : "archive-page"}`} id="top">
    <header className="topbar">
      <div className="wrap head">
        <div className="brand-area">
          <button className="bare hamburger" type="button" aria-controls="site-menu" aria-expanded="false" aria-label="باز کردن منو">
            <Icon name="menu" /><Icon name="close" />
          </button>
          <a href="/" className="logo"><img src={logo} width="100" height="40" alt={settings?.siteName || "هم‌قدم"} /></a>
        </div>
        <nav className="links" id="site-menu" aria-label="منوی اصلی">
          {links.map(({ href, label }) => <a key={href + label} href={href.startsWith("#") ? "/" + href : href}
            aria-current={href === archive ? (reading ? "location" : "page") : undefined}>{label}</a>)}
        </nav>
        <div className="tools">
          <button className="bare" id="theme-toggle" type="button" aria-label="تغییر حالت روشن یا تیره" hidden>
            <Icon name="moon" /><Icon name="sun" />
          </button>
          <a className="bare library-toggle" href={archive + "?saved=1"} aria-label="نوشته‌های ذخیره‌شده" hidden><Icon name="bookmark" /></a>
          <a className="button app-link" href={app}><Icon name="login" />{cta}</a>
        </div>
      </div>
      {reading && <span className="reading-progress" aria-hidden="true" />}
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="journal-footer">
      <div className="wrap foot">
        <section className="app-panel" aria-label="هم‌قدم روی گوشی">
          <h2>هم‌قدم روی گوشی‌ت</h2>
          <div><a href="/#area">نزدیک من</a><a href={archive + "?saved=1"}>ذخیره‌شده‌ها</a></div>
          <button type="button" className="button" id="install-app"><Icon name="install" />افزودن به گوشی</button>
          <img src={`${assets}/assets/fandogh-phone-pose.webp`} alt="" width={1536} height={1024} loading="lazy" />
        </section>
        <div className="foot-brand">
          <a className="logo" href="/"><img src={logo} width="128" height="50" alt="هم‌قدم" /></a>
          <p>{settings?.footerText || "همراه تو، قدم به قدم."}</p>
        </div>
        <nav aria-label="پیوندهای پایانی">
          <a href="/#hosts">برای میزبان‌ها</a><a href="/blog">آرشیو وبلاگ</a><a href="/#faq">سؤالات متداول</a>
          <a href="https://www.instagram.com/hmghadam.app/" target="_blank" rel="noopener">اینستاگرام</a>
          <a href="/admin">مدیریت</a>
        </nav>
        {settings ? <EnamadTrustSeal /> :
          <a href="https://trustseal.enamad.ir/?id=8423175&amp;Code=A1UvI8w05HMyIWEwN1MaxYCYWW2gjDGA" referrerPolicy="origin">نماد اعتماد الکترونیکی</a>}
      </div>
    </footer>
    <dialog id="install-guide" aria-labelledby="guide-heading">
      <form method="dialog"><button className="bare" aria-label="بستن راهنما"><Icon name="close" /></button></form>
      <h2 id="guide-heading">افزودن به گوشی</h2>
      <p>وب‌اپ هم‌قدم را روی گوشی باز کن. در سافاری از منوی اشتراک‌گذاری و در کروم از منوی سه‌نقطه، «افزودن به صفحهٔ اصلی» را انتخاب کن.</p>
      <a className="button" href={app}>باز کردن وب‌اپ</a>
    </dialog>
    <nav className="mobile" id="nav" aria-label="میان‌برها" style={{ "--active": 3 } as React.CSSProperties}>
      <span className="lens" aria-hidden="true" />
      <a href="/"><Icon name="home" /><span>خانه</span></a>
      <a href="/#experiences"><Icon name="ticket" /><span>رویدادها</span></a>
      <a href="/#clubs"><Icon name="user" /><span>دورهمی‌ها</span></a>
      <a href={archive} aria-current="page"><Icon name="book" /><span>مجله</span></a>
    </nav>
    <p id="notice" role="status" aria-live="polite" hidden />
  </div>;
}
