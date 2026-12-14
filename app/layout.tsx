import { faContent } from "@/locales/domain-fa";
import type { Metadata } from "next";
import "./globals.css";
import "@/design-system/tokens.css";
import "@/components/evenline/evenline.css";
import { AppShell } from "@/components/event/app-shell";
import { ThemeProvider } from "@/components/event/theme-provider";
import { AppNavigation } from "@/components/event/app-navigation";
import { EventBrowseProvider } from "@/components/event/event-browse-provider";
import { invitationStorageKey } from "@/lib/date-plans";
import { squirrelRewardReceivePath, squirrelRewardStorageKey } from "@/lib/squirrel-reward-receive";

// Keep the external SDK out of documents that can have a pending reward or invitation token.
const notificationSdk = `
  if (window.location.hostname !== "game.hmghadam.app" &&
      window.location.pathname.replace(/\\/$/, "") !== ${JSON.stringify(squirrelRewardReceivePath)}) {
    let privateLink = window.location.pathname.startsWith("/date-night");
    try {
      privateLink ||= !!window.sessionStorage.getItem(${JSON.stringify(invitationStorageKey)}) ||
        !!window.sessionStorage.getItem(${JSON.stringify(squirrelRewardStorageKey)});
    } catch {}
    if (!privateLink) {
      const sdk = document.createElement("script");
      sdk.src = "https://cdn.kavenegar.com/sdk/page.js?appId=3fd309c7-5f34-4ca8-9252-e57fcb71f5cc";
      sdk.charset = "utf-8";
      sdk.defer = true;
      sdk.async = false;
      document.head.append(sdk);
    }
  }
`;
export const metadata: Metadata = {
  title: faContent.appMetadataTitle,
  description:
    faContent.appMetadataDescription,
  icons: {
    icon: [
      { url: "/favicon.ico?v=456303c4dc5b", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-32x32.png?v=456303c4dc5b", type: "image/png", sizes: "32x32" },
      { url: "/favicon.svg?v=456303c4dc5b", type: "image/svg+xml", sizes: "any" },
    ],
    shortcut: [{ url: "/favicon.ico?v=456303c4dc5b", type: "image/x-icon" }],
    apple: [{ url: "/brand/hamghadam-apple-touch-icon-2b04d97f998d.png", type: "image/png", sizes: "180x180" }],
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script type="module" dangerouslySetInnerHTML={{ __html: notificationSdk }} />
        <script src="/ops-analytics.js" defer />
        {/* The app provides its own accessible light and dark themes. */}
        <meta name="darkreader-lock" />
        <link rel="preload" as="font" type="font/woff2"
          href="/fonts/darbareh/darbareh-variable.woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <ThemeProvider>
          <AppNavigation><EventBrowseProvider><AppShell>{children}</AppShell></EventBrowseProvider></AppNavigation>
        </ThemeProvider>
      </body>
    </html>
  );
}
