"use client";

import { useId } from "react";
import { MAX_EXTERNAL_BOOKING_URL_LENGTH } from "@/lib/external-booking";
import { copy } from "@/locales/fa";
import { fastCopy } from "@/locales/fast-fa";

export function EventPriceFields({ price, originalPrice, externalBookingUrl, onChange, disabled, fieldClassName, hintClassName }: {
  price?: string;
  originalPrice?: string;
  externalBookingUrl?: string;
  onChange?: (field: "price" | "original_price" | "external_booking_url", value: string) => void;
  disabled?: boolean;
  fieldClassName?: string;
  hintClassName?: string;
}) {
  const id = useId();
  return <>
    <label className={fieldClassName}>
      <span id={`${id}-price-label`}>{fastCopy.priceOptional}</span>
      <input name="price" aria-labelledby={`${id}-price-label`} aria-describedby={`${id}-price-help`} inputMode="numeric" dir="ltr" maxLength={15} placeholder={fastCopy.priceUnspecified} value={price} disabled={disabled} onChange={event => onChange?.("price", event.target.value)} />
      <small id={`${id}-price-help`} className={hintClassName}>{fastCopy.priceHint}</small>
    </label>
    <label className={fieldClassName}>
      <span id={`${id}-original-label`}>{copy.originalPrice}</span>
      <input name="original_price" aria-labelledby={`${id}-original-label`} aria-describedby={`${id}-original-help`} inputMode="numeric" dir="ltr" maxLength={15} value={originalPrice} disabled={disabled} onChange={event => onChange?.("original_price", event.target.value)} />
      <small id={`${id}-original-help`} className={hintClassName}>{fastCopy.originalPriceHint}</small>
    </label>
    <label className={fieldClassName}>
      <span id={`${id}-external-label`}>پیوند ثبت‌نام در سایت دیگر (اختیاری)</span>
      <input name="external_booking_url" type="url" dir="ltr" maxLength={MAX_EXTERNAL_BOOKING_URL_LENGTH} spellCheck={false} value={externalBookingUrl} disabled={disabled} aria-labelledby={`${id}-external-label`} aria-describedby={`${id}-external-help`} onChange={event => onChange?.("external_booking_url", event.target.value)} />
      <small id={`${id}-external-help`} className={hintClassName}>نشانی صفحهٔ خرید با https:// را همراه قیمت هر نفر وارد کنید تا دکمهٔ خرید به همان صفحه برود.</small>
    </label>
  </>;
}
