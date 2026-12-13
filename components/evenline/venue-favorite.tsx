"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { toggleVenueFavorite, useVenueFavorites } from "@/hooks/use-venue-favorites";
import type { Venue } from "@/lib/venue-catalog";
import { copy, venueFilterCopy } from "@/locales/fa";
import styles from "./venue-browser.module.css";

export function VenueFavorite({ venue }: { venue: Venue }) {
  const saved = useVenueFavorites().has(venue.id);
  const [error, setError] = useState(false);
  return <><button type="button" className={styles.favorite} aria-pressed={saved} title={venueFilterCopy.savedOnDevice}
    aria-label={`${saved ? copy.saved : copy.save}، ${venue.name}`}
    onClick={() => setError(!toggleVenueFavorite(venue.id))}>
    <Heart size={18} aria-hidden="true" fill={saved ? "currentColor" : "none"} />
  </button>{error && <span className={styles.saveError} role="alert">{copy.saveFailed}</span>}</>;
}
