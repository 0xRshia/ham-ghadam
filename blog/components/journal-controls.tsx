"use client";

import { useEffect } from "react";
import { setupJournal } from "../landing-site/hamghadam-landing/v13/journal.js";

export function JournalControls() {
  useEffect(() => setupJournal(), []);
  return null;
}
