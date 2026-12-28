import type { ReactNode } from "react";
import { JournalAnalytics } from "@/components/journal-analytics";
import { journalStyles, initialTheme } from "@/components/journal-frame";
import { assets } from "@/lib/magazine";

export default function BlogLayout({ children }: { children: ReactNode }) {
  return <>
    {journalStyles.map(name => <link key={name} rel="stylesheet" precedence="magazine" href={`${assets}/${name}.css`} />)}
    <script dangerouslySetInnerHTML={{ __html: initialTheme }} />
    <JournalAnalytics />
    {children}
  </>;
}
