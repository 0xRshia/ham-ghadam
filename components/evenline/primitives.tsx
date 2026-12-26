"use client";

import { useEffect, useRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { connectNavigation, navigationPaths } from "@/blog/landing-site/webapp-v16/navigation.js";
import "@/blog/landing-site/webapp-v16/navigation.css";
import { AppLink } from "@/components/event/app-navigation";
import { usePathname } from "next/navigation";
import sourceIcons from "./source-icons.json";
import { copy } from "@/locales/fa";

type Asset = { src: string; width?: number; height?: number };
export function SourceIcon({ asset, dark, size = 24, directional = false }: { asset: Asset; dark?: Asset; size?: number; directional?: boolean }) {
  return <span className={`el-icon${directional ? " el-directional" : ""}`} style={{ inlineSize: size, blockSize: size }} aria-hidden="true">
    <img className={dark ? "el-light-asset" : undefined} src={asset.src} width={asset.width} height={asset.height} alt="" />
    {dark && <img className="el-dark-asset" src={dark.src} width={dark.width} height={dark.height} alt="" />}
  </span>;
}

export function Button({ variant = "primary", small = false, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary"; small?: boolean }) {
  return <button {...props} className={`el-button el-button-${variant}${small ? " el-button-small" : ""} ${className}`} />;
}

export function Header({ title, back = "/", actions, onBack }: { title?: string; back?: string; actions?: ReactNode; onBack?: () => void }) {
  return <header className="el-header">
    <AppLink href={back} onNavigate={onBack ? event => { event.preventDefault(); onBack(); } : undefined} className="el-icon-button" aria-label={copy.back}><SourceIcon asset={sourceIcons["20"]["arrow-narrow-left"][0].light} dark={sourceIcons["20"]["arrow-narrow-left"][0].dark} size={32} directional /></AppLink>
    {title && <h1>{title}</h1>}<div className="el-header-actions">{actions}</div>
  </header>;
}

export function SectionHeading({ children, href, actions }: { children: ReactNode; href?: string; actions?: ReactNode }) {
  return <div className="el-section-heading"><h2>{children}</h2>{actions ?? (href && <AppLink href={href}>{copy.all}</AppLink>)}</div>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="el-status" role="alert"><p>{message}</p>{retry && <Button onClick={retry}>{copy.retry}</Button>}</div>;
}

export function LoadingState() {
  return <p className="el-status" role="status">{copy.loading}</p>;
}

export function ProfileLink() {
  const icon = sourceIcons["17"]["profile-circle"][0];
  return <AppLink href="/account" className="el-profile-link" aria-label={copy.profile} title={copy.profile}>
    <SourceIcon asset={icon.light} dark={icon.dark} />
  </AppLink>;
}

// The reverse proxy serves discovery separately from the app router.
export function DestinationLink({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  if (href === "/" || href.startsWith("/?")) return <a href={href} {...props} />;
  return <AppLink href={href} {...props} />;
}

const navigation = [
  { href: "/", label: copy.home, icon: navigationPaths.home },
  { href: "/?q=", label: copy.searchTab, icon: navigationPaths.search },
  { href: "/?map=events", label: copy.mapTab, icon: navigationPaths.map },
  { href: "/account", label: copy.profile, icon: navigationPaths.user },
];

function NavigationDock({ path }: { path: string }) {
  const nav = useRef<HTMLElement>(null);
  const active = navigation.findIndex(item => item.href === (path === "/events" ? "/" : path));
  useEffect(() => {
    if (nav.current) return connectNavigation(nav.current).destroy;
  }, []);
  return <nav ref={nav} className="el-navigation appDock" aria-label={copy.navigation} style={{ "--active": active } as CSSProperties}>
    {active >= 0 && <span className="lens" aria-hidden="true" />}
    {navigation.map((item, index) => <DestinationLink key={item.href} href={item.href} draggable={false}
      aria-label={item.label} aria-current={index === active ? "page" : undefined}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={item.icon} />
      </svg>
      <span>{item.label}</span>
    </DestinationLink>)}
  </nav>;
}

export function EvenlineFrame({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, "") || "/";
  const showNavigation = ["/", "/events", "/events/free", "/cafes", "/date-night", "/favorites", "/reservations", "/account"].includes(path);
  return <div className={`el-app${showNavigation ? " el-with-navigation" : ""}`}>
    <div id="main-content" data-route-content className="el-route" tabIndex={-1}>{children}</div>
    {showNavigation && <NavigationDock path={path} />}
  </div>;
}

export { useFavorites } from "@/hooks/use-favorites";
