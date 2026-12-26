# Evenline design system in Hmghadam

The consumer UI is implemented in `components/evenline`, with exact source metadata in `docs/figma/source` and centralized tokens in `design-system/tokens.css`. It retains the existing React/Next/vinext architecture, npm lockfile, API/database adapters and Iranian event domain. No visual component library supplies the Evenline styling. Existing host/admin/scanner tools remain available; new host editors reuse the source inputs and controls.

## Source authority

Prefer component variants, inherited styles, Auto Layout, screen geometry, then exported PNGs. A node's local paint can be stale when an inherited style is present: the selected date (`1219:274`) inherits Secondary/Base even though its local paint is white. `scripts/figma/export-assets.py` resolves these relationships and exports actual paths, strokes, transforms and supported gradients. It refuses unsupported paints rather than silently substituting icons. Metadata and reference screenshots are not loaded into the application bundle.

## Theme roles

| Role | Light | Dark |
| --- | --- | --- |
| Background | White | Gray 900 |
| Surface | White | Gray 800 |
| Inset controls | Gray 50 | Gray 800 |
| Primary text | Gray 900 | Gray 50 |
| Muted text | Gray 400 | Gray 400 |
| Divider | Gray 100 | Gray 700 |
| Accent | Primary/Base | Primary/Base |
| Price background | Primary 100 | Gray 700 |
| Navigation inactive | Gray 400 | Gray 500 |

The foundation audit records the source palette. The app uses `#FF8142` for brand orange and white for labels on solid brand-orange controls. `.el-app` binds semantic roles and `.dark .el-app` switches their theme-dependent values. The ticket holder, white stub, and brand artwork keep their fixed palette. Theme-aware SVG pairs retain their source paints. Geographic tiles follow the provider style described in `map-provider.md`.

The root exports the same Evenline semantic roles for screens that still use the legacy utility classes. Legacy background, foreground, card, primary, border and focus tokens resolve to the corresponding theme roles. Payment success, errors and warnings retain their distinct status colors.

## Type and localization

The app uses the variable Darbareh font. The weight scale in `app/globals.css` makes regular text 300, medium 400, semibold 500, and bold 600. Tailwind utilities and component styles share these weights. Body sizes are 10/12/14/16/18px at 1.5 line height, with source-specific heights for headings from 20 to 48px. Persian typography uses normal letter spacing. Cards use line clamping and truncation where their geometry is fixed. UI copy lives in `locales/fa.ts` and editable product content comes from the API.

Use Persian/Jalali dates in Asia/Tehran, Persian displayed digits and toman prices. Internal timestamps, IDs, amounts and API fields remain normalized. Email, URLs, barcodes and codes use isolated LTR composition. See `rtl-localization.md` for directional review.

## Layout and geometry

The reference frame is 375×812 with 24px content gutters and a 327px content width. The browser omits the drawn 44px status bar and 34px gesture area; real `safe-area-inset-*` values are honored. Most screens keep a 375px maximum width. The account and orders screens expand to 580px, with 14–20px gutters. Discovery, the venue directory and Date Night use up to 1080px. Carousels preserve fixed card sizes and native RTL scrolling, including source gutter-aware scroll snapping.

List-card footers keep the details action on the left in the same row as the city and time. Metadata can shrink and truncate; the action stays intact. Discovery and the account shell use the same floating navigation, icons and scroll behavior from `blog/landing-site/webapp-v16/navigation.css` and `navigation.js`. The dock contracts to icons while scrolling down and reveals labels on upward scroll or keyboard focus. Keep the final content clear of the dock and the device's bottom safe area. On mobile, topic and event rows scroll to both viewport edges with the first card aligned to the heading.

| Component | Visible geometry |
| --- | --- |
| Header / home header | 56 / 72px high |
| Bottom navigation | 69px on mobile, 54px when compact, plus 12px clearance and the bottom safe area |
| Search, input, primary button | 56px high; radius 16 |
| Event card V1 | 272×270; image 248×140 |
| Event card V2 | 250×290; radius 20; inset 226×106 |
| Event list | 327×120; image 88×96 |
| Home categories | 4:3 mascot crops, four then three centered on mobile, one row of seven from 720px |
| Date badge / edition choice | 48×48 / 56×56 |
| Agenda card | 156×201; avatar 64px |
| Notification setting | 327×80; inset icon tile 40px; switch 44×24 |
| Ticket holder / inner stub | 327×556 / 259×300 |
| QR card | 327×389; QR 180px |
| Share sheet | 360px plus real bottom inset |

Visible bounds differ from blur bounds. Shadows and blurs are separate noninteractive layers; they must not enlarge flex items. The 2/4/6/8/10/12/16/18/20/24/32/40/48/56/64/72/80 spacing values are reusable tokens only where actually used. Unique offsets remain beside the component with a source reference. Radius tokens include source values 4/8/10/12/16/20/24/32 and circular 1000. Do not replace them with framework presets.

## Components and states

The app and standalone game share the solid orange primary button and orange outlined secondary button. Native checkboxes and radios use the round Figma artwork. A switch has a neutral track when off and an orange track when on. Interest choices use an orange check, label and outline when selected. Settings rows use a neutral inset surface and a separate icon tile in each theme.

Use the event list card for venue results in both the café directory and map drawer. Its photo, title and details button open the same native venue profile. The location has its own map action. Verified review sentiment occupies the photo badge, distance uses the purple text role, and café amenities use rose chips. Menu checkout and venue filters use the shared `.el-field` inputs and the same button variants as event checkout. The standalone game binds its actions to those same primitives in both themes.

Primitives include source icons, native buttons/inputs, headers, date badges, avatars, switches, OTP cells and section headings. Composite APIs represent card/list/feature variants, organizer cards/rows, collection cards, booking cards, ticket tiers, calendar choices, source skeletons and confirmation/share sheets. Themes do not duplicate component markup. The full source inventory and numbered-screen mapping are in `component-inventory.md`.

Loading is driven by actual fetch or route state; no artificial splash delays exist. Disabled/empty/error states reflect real backend or provider availability. Native dialogs provide keyboard focus containment and Escape dismissal. Real media controls derive duration and progress from HTML media events. Clipboard/native share actions report only completed local actions, never a successful external post.

## Effects and exceptions

Card V2 uses the exact 4px/8px/16px gray-900 shadow at 20%. The video trigger uses the same offsets at 24%. Ticket holder glow, top slot and QR shadow derive from their source nodes. Source radial/linear gradients remain vector assets where their transforms are significant. The source has no wired prototype transitions; the following motion was added at the product owner's request, rather than inferred from Figma.

### Shared motion

Content enters with an 8px rise and a 420ms fade, staggered by at most 120ms. Elements are revealed once when they reach the viewport; nested containers do not compound entrances. Content remains available without JavaScript and focused controls skip/cancel the entrance. Countdown text updates do not replay entrances. Scanner, embedded maps and media are excluded.

Control feedback takes 160ms, color/hover/switch changes 220ms, and sheets 320ms. Desktop card hover rises only 2px; touch devices have no hover movement. Effects use opacity and composition rather than changing geometry. `prefers-reduced-motion` disables entrances and CSS animation/transition; observers and in-flight entrance animations are cleaned up on route changes and when the preference changes. Navigation actions are immediate, with no artificial delay or orange focus/glow effect.

Functional adaptations are documented in the source audit: six-digit Hmghadam verification, no Google/Apple sign-in, genuine payment methods, independent dated event editions, secure admission tokens, initials for accounts lacking images, provider attribution and accessible error states. These do not pretend source sample data is production data.

Event details place the existing registration countdown at the upper left of the hero, in three 48px tiles with 12px corners and 4px gaps. At widths up to 360px, tiles shrink to 36px to share the row with the teaser. The actual deadline, four-day visibility window, accessible timer label and closed state remain unchanged. Tile surfaces and text follow the current theme. The navy “مشاهده ویدیو” box with a white camera icon at the upper right of the photo opens the saved, validated HTTPS teaser link; it no longer appears below the description. The overlay can wrap when space is insufficient. Direct video playback remains a separate control at the bottom of the hero. The venue retains its white directions icon beside the heading and adds a full-width address link below the map and its attribution, using the same validated destination. The organizer heading and bordered card display only available organizer data; sample events without an organizer do not acquire a fabricated identity.

Checkout refinements use the source's 327×335 contact panel (20px radius), 287×56 fields, 20px input padding, 16px field gaps, 327×60 update row and 148px purchase CTA. The order card uses the source 88×96 image, 14px two-line title and 10px calendar/time rows; one selected tier produces a 208px summary with subtotal, fee and total. Further tiers grow the summary as actual order data requires. The update control persists an organizer follow, and consent is stated beside the source policy text. Payment shows only the actual configured Zarinpal/free method.

Global scanner/attendee/Leaflet styles are loaded by the server layout to avoid missing CSS-only preload chunks in the retained framework beta. Their selectors remain scoped. Consumer components continue to consume only the source-derived Evenline visual system.

Recovery/verification use the 152×152 source illustrations, a 40px gap before the heading and a 32px gap before the fields. Source headings use 24/36 and descriptions 14/21. The consumer shell owns its navigation and safe-area padding, overriding inherited body spacing from management pages.
