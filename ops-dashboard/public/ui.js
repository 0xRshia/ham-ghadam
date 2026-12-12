import { dayKey, eventEffectiveStatus, statusLabels, statusTones, timezone } from './model.js';
import { compact, num } from './metrics.js';

const path = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2m-8 3h2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  chart: '<path d="M3 3v18h18M8 16v-3m4 3V7m4 9v-6m4 6V5"/>',
  book: '<path d="M4 19V5a2 2 0 0 1 2-2h13v17H6a2 2 0 0 1 0-4h13M8 7h7m-7 4h5"/>',
  headset: '<path d="M3 14v-3a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-4"/><rect x="3" y="12" width="4" height="6" rx="1"/><rect x="17" y="12" width="4" height="6" rx="1"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M10 3h4l.7 2.4 2 .9 2.2-1.1 2 3.5-1.6 1.8v2.9l1.6 1.8-2 3.5-2.2-1.1-2 .9L14 21h-4l-.7-2.5-2-.9-2.2 1.1-2-3.5 1.6-1.8v-2.9L3.1 8.7l2-3.5 2.2 1.1 2-.9z"/>',
  history: '<path d="M3 12a9 9 0 1 1 2.7 6.4M3 5v7h7m2-5v5l3 2"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10m-8 12a2 2 0 0 0 4 0"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m15 6-6 6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  rise: '<path d="m3 17 6-6 4 4 7-8m-6 0h6v6"/>',
  userPlus: '<circle cx="9" cy="8" r="3.7"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m4-13v6m-3-3h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  external: '<path d="M13 5h6v6m-9 3 9-9m-8 0H5v14h14v-6"/>',
  file: '<path d="M7 3h7l5 5v13H5V3h2zm7 0v6h5M8 13h8m-8 4h6"/>',
  edit: '<path d="m15 5 4 4M4 20l4.4-1 11-11a1.8 1.8 0 0 0 0-2.5l-1-1a1.8 1.8 0 0 0-2.5 0l-11 11z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  warning: '<path d="M10.3 4.2 2.4 18a1.3 1.3 0 0 0 1.1 2h17a1.3 1.3 0 0 0 1.1-2L13.7 4.2a2 2 0 0 0-3.4 0ZM12 9v4m0 3h.01"/>',
  shield: '<path d="M12 22S4 18 4 11V5l8-3 8 3v6c0 7-8 11-8 11z"/><path d="m9 12 2 2 4-4"/>',
  link: '<path d="M10 13a4 4 0 0 0 5.7.2l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7m2.7 4.8a4 4 0 0 0-5.7-.2l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  tag: '<path d="M3 3h8l10 10-8 8L3 11z"/><path d="M7.5 7.5h.01"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-12h-7z"/>',
  trash: '<path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'
};
const landingIcons = {home:'home', map:'map', user:'profile', search:'search'};
export function icon(name, size = 20) {
  if (Object.hasOwn(landingIcons, name)) {
    return `<span aria-hidden="true" class="app-icon icon-${landingIcons[name]}" style="--icon-size:${size}px"></span>`;
  }
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path[name] ?? path.file}</svg>`;
}
export function esc(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
export function fa(value) {
  return num.format(value ?? 0);
}
export function localDate(date, options = {}) {
  if (!date) return '—';
  const instant = new Date(date.length === 10 ? date + 'T12:00:00Z' : date);
  if (!Number.isFinite(instant.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {calendar: 'persian', timeZone: timezone, day:'numeric', month:'long', ...options}).format(instant);
}
export function safeImage(image) {
  if (/^[a-z0-9.-]+\.webp$/.test(image ?? '')) return new URL('./assets/' + image, import.meta.url).href;
  try {
    const url = new URL(image);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Missing image. */ }
  return new URL('./assets/topic-art.webp', import.meta.url).href;
}
export function pill(record) {
  const status = typeof record === 'string' ? record : eventEffectiveStatus(record);
  return `<span class="pill ${statusTones[status] ?? 'gray'}"><i></i>${esc(statusLabels[status] ?? status)}</span>`;
}
export function action(label, data, glyph = '', variant = 'button') {
  return `<button type="button" class="${variant}" ${data}>${glyph ? icon(glyph, 18) : ''}<span>${esc(label)}</span></button>`;
}
export function iconAction(label, data, glyph, variant = 'icon-button') {
  return `<button type="button" class="${variant}" ${data} title="${esc(label)}" aria-label="${esc(label)}">${icon(glyph, 19)}</button>`;
}
export function panelHead(title, hint = '', trailing = '') {
  return `<div class="panel-head"><div><h2>${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ''}</div>${trailing}</div>`;
}
export function empty(title, text, glyph = 'file', button = '') {
  return `<div class="empty"><div class="empty-icon">${icon(glyph, 27)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${button}</div>`;
}
const report = new Intl.NumberFormat('fa-IR', {style:'percent', maximumFractionDigits:0});
export function pct(value) {
  return report.format(value / 100);
}
export function diffPill(value) {
  if (value === null || value === 0) return '';
  return `<span class="delta" dir="ltr">${value > 0 ? '+' : '−'}${pct(Math.abs(value))}</span>`;
}
function linePath(data, xs, y) {
  return data.map((value, i) => (i ? 'L' : 'M') + xs[i].toFixed(2) + ',' + y(value).toFixed(2)).join(' ');
}
export function activityChart(data, target, showPrevious, focusIndex) {
  const points = data.daily;
  const len = points.length;
  const left = 48, right = 756, top = 12, bottom = 160;
  const xs = points.map((_, i) => left + i * (right - left) / Math.max(1, len - 1));
  const maximum = Math.max(...points, ...(showPrevious ? data.previous : []), target || 0, 20);
  const step = Math.max(5, Math.ceil(maximum / 4 / (maximum > 300 ? 100 : maximum > 50 ? 10 : 5)) * (maximum > 300 ? 100 : maximum > 50 ? 10 : 5));
  const ymax = step * 4;
  const y = n => bottom - n / ymax * (bottom - top);
  const levels = Array.from({length: 5}, (_, i) => step * i);
  const ticks = new Set([0, ...points.flatMap((_, i) => i % Math.ceil(len / 7) === 0 && i < len - 2 ? [i] : []), len - 1]);
  const index = Math.max(0, Math.min(len - 1, focusIndex ?? len - 1));
  return `<div class="chart-main" dir="ltr">
    <svg class="activity-svg" viewBox="0 0 780 197" role="img" aria-label="نمودار کاربران فعال روزانه. برای داده‌های دقیق جدول نمودار را باز کنید.">
      ${levels.map(n => `<path class="chart-grid" d="M${left},${y(n)}H${right}"/><text x="34" y="${y(n)+4}" text-anchor="end">${compact(n)}</text>`).join('')}
      ${target ? `<path class="chart-target" d="M${left},${y(target)}H${right}"/>` : ''}
      ${showPrevious ? `<path class="chart-previous" d="${linePath(data.previous,xs,y)}"/>` : ''}
      <path class="chart-line" d="${linePath(points,xs,y)}"/>
      ${focusIndex == null ? '' : `<path class="chart-crosshair" d="M${xs[index]},${top}V${bottom}"/>`}
      <circle class="chart-dot" cx="${xs[index]}" cy="${y(points[index])}" r="5"/>
      ${[...ticks].map(i => `<text class="chart-date ${i>0 && i<len-1 && i%2 ? 'chart-date-secondary' : ''}" x="${xs[i]}" y="185" text-anchor="${i===0?'start':i===len-1?'end':'middle'}">${esc(localDate(data.dates[i], {month:'short'}))}</text>`).join('')}
    </svg>
    <div class="chart-targets" aria-hidden="true">${points.map((_, i) => `<span data-chart-index="${i}"></span>`).join('')}</div>
  </div>`;
}
export function brandMark() {
  return `<picture class="brand-mark"><img class="light-mark" src="/fast/ops/assets/fondogh-mark.png" alt=""><img class="dark-mark" src="/fast/ops/assets/fondogh-mark-dark.png" alt=""></picture>`;
}
export function sourceName(source) {
  return source === 'imported' ? 'دادهٔ ثبت‌شده' : 'دادهٔ نمونه';
}
export const today = () => dayKey();
