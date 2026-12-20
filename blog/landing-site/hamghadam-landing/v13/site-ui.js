"use strict";

window.normalizeText = function normalizeText(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/gu, "")
    .replace(/[يى]/gu, "ی")
    .replace(/ك/gu, "ک")
    .replace(/[أإآ]/gu, "ا")
    .replace(/[۰-۹]/gu, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/gu, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .replace(/گفت *و *گو/gu, "گفتگو")
    .trim();
};

for (const card of document.querySelectorAll(".story")) {
  const cover = card.querySelector(".story-cover img");
  card.addEventListener("focus", () => {
    const row = card.parentElement;
    if (row.scrollWidth > row.clientWidth && card.matches(":focus-visible")) {
      card.scrollIntoView({ block: "nearest", inline: "start", behavior: "instant" });
    }
  });
  function updateCover() {
    if (!cover.complete) {
      card.setAttribute("aria-busy", "true");
      return;
    }
    card.removeAttribute("aria-busy");
    card.classList.toggle("cover-unavailable", cover.naturalWidth === 0);
  }
  cover.addEventListener("load", updateCover);
  cover.addEventListener("error", updateCover);
  updateCover();
}
