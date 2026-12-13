"use client";

import { DayPicker } from "@daypicker/persian";
import { TZDate } from "react-day-picker";
import classNames from "react-day-picker/style.module.css";
import { tehranDay } from "@/lib/event-schedule";
import { copy } from "@/locales/fa";
import styles from "./ticket-list.module.css";

const zone = "Asia/Tehran";
const inTehran = (timestamp: number) => new TZDate(timestamp, zone);

export default function TicketPicker({ today, center, day, dates, onSelect }: {
  today: number; center: number; day: number | null; dates: Set<number>; onSelect: (day: number | null) => void;
}) {
  return <div className={styles.picker}>
    <DayPicker mode="single" timeZone={zone} today={inTehran(today)} defaultMonth={inTehran(day ?? center)}
      selected={day === null ? undefined : inTehran(day)} aria-label={copy.dateInput} classNames={classNames}
      modifiers={{ booked: Array.from(dates, inTehran) }} modifiersClassNames={{ booked: styles.booked }}
      onSelect={value => onSelect(value ? tehranDay(+value) : null)} />
  </div>;
}
