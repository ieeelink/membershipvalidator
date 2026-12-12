# YESS Portal — Design System

The single source of truth for the portal redesign. Every page, component and pull request follows this file.
If this file and a reference image disagree, **this file wins**. If this file is silent, match the reference images in `docs/design-refs/`.

---

## 0. How to use this file (for humans and Claude Code)

1. Read this file fully before touching any UI.
2. Open and **look at** every image in `docs/design-refs/` before building a component. The section-1 table says what to take from each one.
3. Use only the tokens in section 3. No raw hex, px radius or shadow values inside component CSS.
4. Re-skin, don't rewrite: keep existing data fetching, `useAction`, `Field`, `Modal` logic, and the API contracts. Change markup and CSS only, unless a section here explicitly asks for new data.
5. Every visual change gets a Playwright screenshot at **375px and 1280px** for each affected role.

---

## 1. Where the look comes from

The portal combines five references into one look. **This is a numbers-first operations dashboard: calm grey canvas, near-white cards, huge numbers, tiny grey labels, black pills, one loud card per screen.**

| Reference | File | What we take | What we leave out |
|---|---|---|---|
| **Zentra (overview, close-up)** | `zentra-overview-closeup.png` | The funnel: column labels and numbers above the bars, the active column solid with a soft blue glow behind it, inactive bars striped and fading downward, a small marker pill above each bar, and a white tooltip pill with `count \| conversion \| drop-off`. Huge "Overview" title in regular weight. | The AI prompt bar ("What would you like to explore next?") |
| **Zentra (full overview)** | `zentra-overview-full.png` | The black nav pill with a slight raised look. The date-range segmented control. The big total with a floating white change pill (▲ 15%). Breakdown rows: label on the left, value on the right, striped bar under it. Dot-matrix chart with a "Peak: Wed" pill. "vs last period +34,002" on the right. Step-line chart with a value pill. The one gradient insight card with grain. Round `···` buttons. | The coloured logo tile, "Add widget" |
| **FacilityFlow** | `facilityflow-dashboard.png` | Bare numbers on the canvas with no card (Open tasks 24 / In progress 14 / Unassigned 10). Title plus a grey "6 overdue tasks need attention" line. Big date block in the top-right corner. Stacked cards with a soft white-to-blue gradient for "needs attention". The "Next to do" list (title, grey `place – detail` line, priority mark on the right). Activity feed where finished items turn green with a ✓. Thin tick bars per location. Thin paired bars (reported vs resolved). Black capsule nav, reused for the **mobile tab bar**. Small header pattern: icon + grey label + "View all" on the right. | Thin rounded font, the 3D monitor, weather widget, calendar |
| **HR planner** | `hr-absences-timeline.png` | Timeline grid: rounded cells, grey **hatching** for unavailable cells, a dashed "now" line, coloured bars with an icon circle and a white status chip (`• Approved`). Yellow "happening soon" card with an `In 15 min` chip. `5/10 tasks done` progress chip. Pill buttons with icons. Avatar stack with `8+`. | AI orb / "Ask me anything", left icon rail, photos |
| **SugarCRM** | `sugarcrm-pipeline.png` | Avatar row with small count badges. Stage columns joined by connector lines (**desktop only**). A black filled tile marking the selected stage. Round outlined icon buttons. | Lavender glass background, photos, half-donut charts, left icon rail |

**Overall:** the Zentra layout and number treatment, the FacilityFlow list and attention patterns, HR's chips, hatching and timeline, and SugarCRM's stage columns only where there's width for them.

---

## 2. Principles

1. **Numbers are the heroes.** Big, tabular, tightly tracked. Labels are small, grey and in sentence case. Every number has a label and, where it means something, context ("of ₹10,000", "vs yesterday").
2. **Emphasis moves, colour doesn't.** In a row of related numbers, the selected one is ink and the rest are faint. Selecting another moves the ink.
3. **Colour means something or it isn't used.** Neutrals carry the layout. Blue (accent) means data or selection. Green, amber and red mean status. Nothing is coloured for decoration.
4. **Black means action.** Primary buttons and the active nav item are black ink pills. Blue is never a button colour.
5. **One loud surface per screen.** At most one of: the gradient insight card, the yellow "soon" card, or the student confirmation card.
6. **Stripes mean "not yet" or "not available".** Striped colour = a stage or category not in focus. Grey hatching = remaining, empty, paused or unavailable.
7. **Calm surfaces, floating details.** Cards are flat with a hairline border and a whisper of shadow. Only small white pills (tooltips, change pills, active segments, toasts) float with a stronger shadow.
8. **Mobile first for students, CCs and DCs. Desktop first for Core and Admin.** Both must work everywhere.

---

## 3. Tokens

Put this in `apps/web/src/styles/tokens.css` and load it before anything else.

```css
:root {
  color-scheme: light;

  /* ---------- Surfaces ---------- */
  --bg:        #EEEEEC;  /* page canvas (warm grey) */
  --frame:     #F5F5F3;  /* desktop app frame, ≥1280px only */
  --card:      #FAFAF9;  /* default card */
  --raised:    #FFFFFF;  /* floating pills, inputs, tooltips, active segment */
  --sunken:    #E7E7E4;  /* meter tracks, segmented control background, skeletons */

  /* ---------- Ink ---------- */
  --ink:       #111111;  /* primary text, active numbers, primary buttons */
  --ink-2:     #3A3A3A;  /* secondary text, chip text */
  --muted:     #6B6B6B;  /* labels, metadata (≥4.5:1 on --bg and --card) */
  --faint:     #8C8C8C;  /* inactive LARGE numbers only (≥24px), on cards only */
  --line:        rgba(17, 17, 17, .07);
  --line-strong: rgba(17, 17, 17, .12);

  /* ---------- Accent (data + selection, never buttons) ---------- */
  --accent:        #2F5BFF;
  --accent-strong: #1E3BD6;
  --accent-deep:   #2B1E9E;  /* gradient end, Zentra indigo */
  --accent-tint:   #C9D5FF;  /* connectors, markers, light bars */
  --accent-soft:   #EEF2FF;  /* active-column glow, selected row */

  /* ---------- Status ---------- */
  --ok:   #146F4B;  --ok-fill:   #2BB673;  --ok-soft:   #E3F5EC;   /* completed, approved, active */
  --warn: #9A5B00;  --warn-fill: #F2B53A;  --warn-soft: #FDF1D6;   /* pending, expiring, low balance */
  --bad:  #A93A23;  --bad-fill:  #E8603C;  --bad-soft:  #FCE7E0;   /* failed, declined, rejected */
  /* neutral status (revoked, expired, paused) uses --ink-2 on --sunken */

  /* ---------- Categorical (charts only, fixed order) ----------
     Ticket types get a colour by creation order and keep it everywhere (charts, swatches, bars):
     1st type created --c-1, 2nd --c-3, then --c-2, --c-4, --c-5 (lib/ticketColors.ts). */
  --c-1: #2F5BFF;  /* blue   */
  --c-2: #2BB673;  /* green  */
  --c-3: #E5609A;  /* pink   */
  --c-4: #7B5CF0;  /* purple */
  --c-5: #F2B53A;  /* amber  */

  /* ---------- Channels for translucent overlays: rgb(var(--white-rgb) / .6) ---------- */
  --white-rgb: 255 255 255;
  --ink-rgb:   17 17 17;
  --scrim-rgb: 12 18 70;   /* the student confirmation card's scrim */
  --on-dark:   #fff;       /* text and icons on ink, accent or a loud card's dark part */

  /* ---------- Loud surfaces (max one per screen) ---------- */
  --grad-insight:
    radial-gradient(110% 80% at 100% 0%, #F4A97C 0%, rgba(244,169,124,0) 55%),
    radial-gradient(90% 90% at 0% 100%, #16237A 0%, rgba(22,35,122,0) 65%),
    linear-gradient(155deg, #E7C2A8 0%, #7D9BE0 50%, #1E2F86 100%);
  --grad-soon: linear-gradient(160deg, #FBE38E 0%, #F4CF52 100%);
  /* quiet gradient, not counted as loud */
  --grad-soft: linear-gradient(180deg, #FFFFFF 0%, #E8F1FB 100%);

  /* ---------- Type ---------- */
  --font-sans: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;

  --fs-display: clamp(2.5rem, 1.75rem + 3.2vw, 4.5rem);    /* 40 → 72  page title */
  --fs-hero:    clamp(2.75rem, 1.9rem + 3.6vw, 4.75rem);   /* 44 → 76  hero number */
  --fs-num-lg:  clamp(2rem, 1.6rem + 1.7vw, 3rem);         /* 32 → 48  card number */
  --fs-num-md:  clamp(1.5rem, 1.3rem + .8vw, 2rem);        /* 24 → 32  funnel / row numbers */
  --fs-title:   clamp(1.25rem, 1.1rem + .6vw, 1.625rem);   /* 20 → 26  major card title */
  --fs-body:    0.9375rem;  /* 15 */
  --fs-label:   0.8125rem;  /* 13 */
  --fs-micro:   0.75rem;    /* 12 */

  --tr-display: -0.045em;
  --tr-num:     -0.035em;
  --tr-title:   -0.02em;

  /* ---------- Space (8pt, 4 for fine-tuning) ---------- */
  --s-1: 4px;  --s-2: 8px;  --s-3: 12px; --s-4: 16px; --s-5: 20px;
  --s-6: 24px; --s-8: 32px; --s-10: 40px; --s-12: 48px; --s-16: 64px;

  /* ---------- Radius ---------- */
  --r-chip:  10px;   /* rectangular chips, timeline day cells */
  --r-inner: 14px;   /* inputs, inner tiles, list hover areas */
  --r-card:  24px;   /* cards */
  --r-sheet: 28px;   /* dialogs, bottom sheets */
  --r-frame: 32px;   /* desktop app frame */
  --r-pill:  999px;  /* buttons, chips, nav, segmented, avatars */

  /* ---------- Shadow ---------- */
  --sh-card:  0 1px 2px rgba(17,17,17,.04), 0 8px 24px -12px rgba(17,17,17,.08);
  --sh-float: 0 2px 4px rgba(17,17,17,.04), 0 10px 24px -8px rgba(17,17,17,.16);
  --sh-ink:   inset 0 1px 0 rgba(255,255,255,.14), 0 1px 2px rgba(0,0,0,.2), 0 8px 18px -6px rgba(0,0,0,.4);
  --sh-sheet: 0 -8px 40px -8px rgba(17,17,17,.18);

  /* ---------- Motion ---------- */
  --ease:   cubic-bezier(.2, .8, .2, 1);
  --t-fast: 120ms;
  --t-base: 200ms;
  --t-slow: 400ms;

  /* ---------- Layout ---------- */
  --container: 1240px;
  --gutter:    16px;
  --tabbar-h:  64px;
  --tap:       44px;   /* minimum tap target */
}
```

**Dark mode is off** for this redesign. Remove the `prefers-color-scheme: dark` block and keep `color-scheme: light`.

### Contrast rules
- `--muted` is the lightest colour allowed for text under 24px.
- `--faint` only for inactive numbers ≥24px **on cards** (≈3.2:1). Never on `--bg`, never for labels.
- White text only on `--ink`, `--accent`, `--accent-strong`, or the dark lower-left of `--grad-insight`.
- Count badges on `--warn-fill` use `--ink` text, not white.
- Status **text** tokens (`--ok`, `--warn`, `--bad`) are ≥4.5:1 on their `*-soft` background, on `--card` and on `--raised` (lowest: `--warn` on `--warn-soft`, 4.8:1). The `*-fill` tokens are for dots, bars and icons, never for small text.
- Long text in an error state (more than a short title) is `--ink`; `--bad` goes only on the alert icon and the title.

---

## 4. Patterns (shared CSS)

Put these in `apps/web/src/styles/patterns.css`.

```css
/* Striped colour: a category or stage not in focus (Zentra bars) */
.fill-striped {
  background:
    repeating-linear-gradient(135deg, rgba(255,255,255,.55) 0 2px, transparent 2px 8px),
    var(--fill, var(--accent));
}

/* Grey hatching: remaining, empty, paused, unavailable (HR weekends) */
.hatch {
  background:
    repeating-linear-gradient(135deg, var(--line-strong) 0 1.5px, transparent 1.5px 7px),
    var(--sunken);
}

/* Black ink pill: primary button + active nav (Zentra "Home") */
.ink-pill {
  background: linear-gradient(180deg, #2C2C2C 0%, #111 100%);
  color: #fff;
  box-shadow: var(--sh-ink);
}

/* Fade-down: inactive funnel bars */
.fade-down { mask-image: linear-gradient(to bottom, #000 30%, transparent 100%); }

/* Grain for loud gradient cards */
.grain { position: relative; isolation: isolate; }
.grain::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='.5'/></svg>");
  mix-blend-mode: overlay; opacity: .22;
}

/* Tabular numbers everywhere numbers appear */
.num { font-variant-numeric: tabular-nums; letter-spacing: var(--tr-num); line-height: 1; }
```

---

## 5. Typography

**Fonts:** Geist (UI and numbers) and Geist Mono (ticket IDs, OTP codes, invite tokens, CSV-ish IDs).
- Self-host the **variable** `.woff2` files from Vercel's official Geist release in `apps/web/public/fonts/`. Latin subset only. No Google Fonts request.
- `font-display: swap`, plus `<link rel="preload">` for the sans file only.
- Load it on every page, including `/register`.

| Style | Token | Weight | Tracking | Line height | Use |
|---|---|---|---|---|---|
| Display | `--fs-display` | 400 | `--tr-display` | 1.0 | Page title ("Overview", "Approvals") |
| Hero number | `--fs-hero` | 500 | `--tr-num` | 1.0 | The single most important number on a screen |
| Card number | `--fs-num-lg` | 500 | `--tr-num` | 1.0 | Totals inside cards, bare stat row |
| Row number | `--fs-num-md` | 400 (ink) / 400 (faint) | `--tr-num` | 1.0 | Funnel column numbers, compact stats |
| Card title | `--fs-title` | 500 | `--tr-title` | 1.15 | Major card header ("Money", "Activation") |
| Body | `--fs-body` | 400 | 0 | 1.5 | Text, list titles (500 for list titles) |
| Label | `--fs-label` | 400 | 0 | 1.35 | Stat labels, list subtitles, column labels (`--muted`) |
| Micro | `--fs-micro` | 500 | .01em | 1.3 | Chips, badges, axis labels, timestamps |
| Mono ID | `--fs-num-md` / `--fs-body` | 500 | .04em | 1.1 | Ticket IDs |

Rules:
- **Sentence case everywhere.** No uppercase labels, no letter-spaced eyebrows.
- No weight below 400. No 700+. The hierarchy comes from size, not weight.
- `.num` on every number, including in tables, chips and buttons ("Pending 12").
- Fractions: `142 / 200` → `142` in ink at full size, ` / 200` in `--faint` at 60% of the size.
- Currency symbol at 60% size and `--muted`, aligned to the cap height: <small>₹</small>6,500.

---

## 6. Number formatting

All formatting goes through one helper, `apps/web/src/lib/format.ts`, using the **en-IN** locale.

| Kind | Format | Example |
|---|---|---|
| Count | `Intl.NumberFormat('en-IN')` | 3,214 · 1,00,000 |
| Count, tight spaces only | compact over 9,999 | 12.4k |
| Money | ₹ + en-IN, no paise unless non-zero | ₹6,500 · ₹1,25,000 |
| Money, tight spaces only | lakh compact at ₹1,00,000 and above | ₹1.2L |
| Percent | 0 decimals; 1 decimal under 10% | 89% · 4.5% |
| Delta | sign + value, real minus sign (U+2212) | +128 · −12 |
| Date | `19 Dec`, with year only if it's not the current one | 19 Dec |
| Time | 12-hour, lowercase | 4:53 pm |
| Relative | under 1 min "Just now", "12 min ago", "2 h ago", "Yesterday", then the date | 2 h ago |
| Ticket ID | as stored, Geist Mono | — |

Never compact a hero number or a money hero. Compact only in chips, table cells and chart labels.

---

## 7. Layout and the app shell

### Breakpoints
`sm 480` · `md 768` · `lg 1024` · `xl 1280`. Mobile-first CSS (`min-width` queries).

### Page structure
- **Mobile (<768):** `--bg` full-bleed, 16px side padding, cards full width, 12px gap between cards. Bottom padding = `--tabbar-h` + 32px + safe area.
- **Tablet (768–1023):** 24px padding, 2-column card grid where noted.
- **Desktop (≥1024):** 12-column grid, `--gutter` gaps, max width `--container`, centred.
- **Wide (≥1280):** the whole app sits in a rounded **frame** (`--frame`, `--r-frame`, 16px margin from the window edge), like Zentra and HR.

### Top bar (desktop, ≥1024)
```
[YESS wordmark · IEEE LINK]      ( Overview )  Approvals ³  Colleges  Registrations  More ▾      [19 Dec 2026 · MBCET, Thiruvananthapuram / 32 days to go]  (🔔) (BA)
```
- Left: "YESS" wordmark (`--fs-title`, 500) with "IEEE LINK" under it in `--fs-micro` `--muted`.
- Centre: nav items as plain text (`--fs-body`, 500, `--ink-2`), 40px tall, 16px horizontal padding. **Active = `.ink-pill`**, `--r-pill`.
- Count badge after a nav label: 18px pill, `--warn-fill` background, `--ink` text, `--fs-micro`.
- Right: the countdown block, then round icon buttons.
- "More ▾" opens a popover menu: `--raised`, `--r-inner`, `--sh-float`, 8px padding, 40px rows.

### Countdown block (from FacilityFlow's date and weather corner)
- **Lives only in the top bar**, never in a page header.
- **≥1280px: two lines, right-aligned:** `--fs-micro --muted` "19 Dec 2026 · MBCET, Thiruvananthapuram", then `--fs-num-md` ink "32 days to go".
- **Below 1280px: a compact chip** in the top bar: `--raised` pill, calendar icon, "32 days · MBCET" in `.num` 500.
- The full venue name is only in the `title` attribute (and in emails).
- On event day: "Today" in `--ok`. After the event: hide it.
- Data: `/api/event` → `event_date`, `venue_short` ("MBCET"), `venue_short_city` ("MBCET, Thiruvananthapuram"), `venue` (full name).

**Venue names, by place:** short "MBCET" in the countdown chip, other chips and on mobile · "MBCET, Thiruvananthapuram" on the ticket stub and in the two-line countdown · the full name ("Mar Baselios College of Engineering and Technology (Autonomous), Thiruvananthapuram") only in emails and `title` attributes.

### Top bar (mobile, <1024)
`[YESS]  ······  (📅 32 days · MBCET)  (BA)` — 56px tall, sits on `--bg` (no card), scrolls away.

### Bottom tab bar (mobile, <1024) — FacilityFlow's black capsule
- Fixed, `bottom: calc(12px + env(safe-area-inset-bottom))`, 12px from the sides, `--tabbar-h` tall.
- `.ink-pill` capsule, `--r-pill`. Max 5 items.
- Each item is an icon (20px) above a label (`--fs-micro`). Inactive is white at 60% opacity. **Active = white pill inside the capsule with ink text** (FacilityFlow's "Dashboard" pill).
- Badge counts sit on the icon's top-right.

### Floating action button (CC Invite, DC Top-up)
- 56px circle, `.ink-pill`, plus or top-up icon (24px). On desktop it's an extended pill with an icon and label ("Invite").
- Mobile position: right 16px, `bottom: calc(var(--tabbar-h) + 24px + env(safe-area-inset-bottom))`.
- Hide it while a sheet is open. Never let it cover the last list row (pages get extra bottom padding).
- **Disabled** (e.g. sales paused): 40% opacity and no shadow, but still tappable. It opens its sheet, which says why the action can't be used now and disables the primary button. `aria-label` and `title` carry the reason.

### Page header
```
Overview                                          [ This week ▾ | compared to | Last week ▾ ]
6 approvals need attention
```
- Title `--fs-display`. Subtitle `--fs-body --muted`, 8px below, phrased as "number + what needs doing" (FacilityFlow's "6 overdue tasks need attention"). If nothing needs attention, no subtitle.
- Right: page controls (segmented control or filters). On mobile they drop below the subtitle and scroll horizontally.
- 32px from the header to the first card on desktop, 24px on mobile.

---

## 8. Components

### 8.1 Card
- `--card`, `1px solid var(--line)`, `--r-card`, `--sh-card`. Padding 24px (20px under 480px).
- **Major card header** (Zentra): title `--fs-title` ink on the left, round `···` icon button (40px) or a "View all ↗" pill on the right. 20px below the header.
- **Minor card header** (FacilityFlow): 16px line icon + label `--fs-label --muted`, optional `· 7` count; "View all" text link on the right. 12px below the header.
- Use a major card for the primary content of a page (funnel, money, approvals). Use a minor card for supporting lists (activity, next to do, top colleges).
- Inner divider: `1px var(--line)`, 20px vertical margin.
- Clickable cards: whole-card link, hover `--raised` background, `--t-fast`. No lift, no scale.

### 8.2 Loud cards (max one per screen)
**Insight card** (Zentra "Insights"):
- `--grad-insight` + `.grain`, `--r-card`, no border, min-height 280px desktop / 220px mobile.
- Top-left: glass chip "Insight" (`rgba(255,255,255,.18)`, `1px rgba(255,255,255,.35)`, `backdrop-filter: blur(8px)`, lightbulb icon).
- **All text sits in the lower-left 60%** (the dark area). Number in `--fs-hero`, weight 300 is allowed *only here*, white. Headline `--fs-title` 500 white. Body `--fs-body` white at 80%.
- Several insights: segmented progress bars at the bottom (3px, white at 35%, active one solid white), auto-advance 6s, paused on hover. Respect reduced motion.
- Content is rule-based, never AI. Example: "12 colleges haven't sent a single invite. 4 of them are in Kollam."

**Soon card** (HR "Tech Innovations Summit"):
- `--grad-soon`, `--r-card`, ink text, no border.
- Top-right chip: `--raised` pill with a red dot, "In 15 min" or "Links close in 6 h".
- Use for time-sensitive work: approvals waiting (Core), pending invites in the last 48 h before the end of the event day (CC).
- It may hold list rows: at most 3 compact rows (title, one muted line, one action or chevron), then "+N more" as a link to the full list. Rows sit on white at 55% (`rgba(255,255,255,.55)`) or directly on the yellow with darker dividers.

### 8.3 Attention stack (FacilityFlow stacked cards)
- The front card is a normal card with `--grad-soft` background. Two "ghost" cards peek out behind it (offset 8px and 16px, scaled 0.96 and 0.92, `--card`, 60% and 30% opacity).
- Content: title `--fs-title`, grey `place – detail` line, chips at the bottom (`Failed`, `Today`).
- Footer, outside the card: `‹ 3 of 6 ›` with round buttons and a label like "6 need a call". Swipe on mobile.
- Use for: the DC's "Needs a call" list and Admin's "Next to do", when items are individual and urgent.
- Navigation: the ‹ › buttons, a horizontal swipe on touch (a 40px drag or more moves one item), and ←/→ when the stack has focus. The footer reads "‹ 2 of 6 ›" and is announced (`aria-live="polite"`). With reduced motion, items swap without sliding.

### 8.4 Stats
**Bare stat row** (FacilityFlow, no card, directly on `--bg`):
```
Issued        Completed      Pending
412           358            54
```
- Label `--fs-label --muted`, 8px above the number `--fs-num-lg` ink. 48px between columns on desktop. On mobile, a grid with 16px gaps: **2–3 stats in one row; 4 stats in a 2×2 grid** (never 3 + 1); 5 stats in rows of 3.
- Use once per page, right under the header.
- **Aligned stat grid** (many stats with long labels, e.g. the Website entries summary card; `StatRow grid`): a real grid where each stat is a subgrid of label / number / sub-line, so in every row the labels share one top line and the **numbers share one baseline**, however many lines a label wraps to. One row from 1024px, 4 columns from 768px, 3 from 480px, 2 below; still aligned per row when it wraps.

**Selectable stat row** (Zentra funnel header):
- Same as above, but inside a card. **Selected = ink, others = `--faint`**, label always `--muted`.
- Tapping a stat selects it and filters the content below or deep-links to a filtered list.
- `role="tablist"`, each stat is `role="tab"`.

**Hero stat card** (Zentra "Gross Volume"):
```
Money
₹6,500  (▲ ₹2,000 today)
──────────────────────────
Spent                 ₹3,500
[▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░]
Allotted             ₹10,000
```
- Hero number `--fs-hero`, change pill to the right, top-aligned.
- Breakdown rows: label `--fs-body --muted` on the left, value `--fs-body` ink `.num` on the right. Striped bar under each row (12px, `--r-pill`, `--sunken` track, `.fill-striped` with `--fill: var(--c-n)`).

**Compact stat with chart** (Zentra "Transactions"):
`[ 106k ]   [ dot matrix with Peak: Wed ]   [ vs last period / +34,002 ]`
- Desktop: three zones in a row. Mobile: number and comparison on top, chart below.

**Change pill:**
- `--raised`, `--sh-float`, `--r-pill`, 28px tall, `--fs-micro` 500.
- ▲ in `--ok`, ▼ in `--bad`, "—" in `--muted`. The text says what the change is against ("today", "vs yesterday").
- **Only where per-day data exists for that scope** (today: event-wide, Admin and Core). No pill on a CC's or DC's numbers until a scoped per-day endpoint exists; never a placeholder.

### 8.5 Meter (money)
- Track 12px, `--r-pill`. **Used part: solid** (`--accent` for money; the `seats` ink variant is unused since the seat cap went). **Remaining: `.hatch`.**
- Labels above: on the left, the value in focus (`₹6,500 left`, `.num` 500); on the right, the total in `--muted` (`of ₹10,000`).
- Below 20% remaining: the used part turns `--warn-fill` and a "Low balance" chip appears. At 0: `--bad-fill` and a "No balance" chip.
- When the college is paused, the whole meter is `.hatch` with a pause icon and "Paused".

### 8.6 Tick meter (FacilityFlow "Locations")
- Number above (`--fs-num-md`), then 20 vertical ticks (2px wide, 14px tall, 4px gap). Filled ticks `--ink-2`, empty ticks `--line-strong`, problem ticks `--bad-fill`.
- **A tick meter always means registration progress: ticks = completed out of issued; the number = completed.** Use it per college, district or ticket type in lists and leaderboards. Problem ticks (`--bad-fill`) when the row has a problem (no balance, no CC).
- Money never goes in a tick meter: it appears only through the Meter (§8.5), the money card and "₹X left" text.

### 8.7 Funnel (Zentra "Payments") — the college activation funnel
Stages: **Colleges → CC added → CC active → Funded → Inviting → Registering**.
- **Stages are cumulative:** each stage counts the colleges (non-Direct, not archived) that reached it **and every earlier stage**, so the numbers never go up from left to right. Every stage counts colleges ("Registering" = at least one completed registration). This is computed in the endpoint query, not in the UI.
- A college that reached a later stage while skipping an earlier one (e.g. funded but its CC never signed in) is **not** in the funnel past the skipped stage; it belongs in "Needs a call" (§8.3).
- Equal-width columns separated by `1px var(--line)` vertical rules.
- Column header: label `--fs-label --muted`, then a number `--fs-num-md` (selected ink, others `--faint`).
- Bars: height proportional to the first stage; each bar spans from its column's left rule to 88% of the column width (Zentra). Inactive bars: `.fill-striped` (accent) + `.fade-down`. **Active bar:** solid `linear-gradient(180deg, var(--accent) 0%, var(--accent-deep) 100%)`, no stripes.
- Active column background: `linear-gradient(180deg, transparent, var(--accent-soft))`.
- Connectors between bars: a narrow slanted face filling the remaining 12%, from this bar's top-right to the next bar's top-left, down to the baseline, in `--accent-tint` at 50% opacity (one SVG polygon per gap).
- Marker: 24×6px pill in `--accent-tint` sitting 8px above each bar.
- Tooltip on hover/focus/tap: `--raised` pill, `--sh-float`, `--fs-label`: **`38 colleges | Conversion 76% | Drop-off −9`**, numbers in 600 ink, separators `--muted`.
- **Mobile (<768): turns into horizontal rows**: label and number on the left, horizontal bar on the right, same fills, tap a row to select it.
- Accessibility: every column is a button, and there's a hidden `<table>` with the same numbers.

### 8.8 Dot matrix (Zentra "Transactions") — busiest days
- One column per day (last 14 days; on mobile, the last 7). Dots 8px, 4px gap, max 6 per column; one dot = `ceil(max / 6)` registrations.
- Colour: `--ok-fill` at 35% opacity normally, 100% for the peak column.
- Peak label: `--raised` chip above the peak column, "Peak: Wed".
- Axis: day initials under the columns, `--fs-micro --muted`.

### 8.9 Step line (Zentra "Retention") — completed over time
- 2px `--accent` step line. Under it, vertical hairlines (1px, `--accent-tint`, 6px apart) clipped to the area under the line.
- Value chip floating on the latest point: `--raised` pill, `.num`.
- X axis: dates (`--fs-micro --muted`). No y-axis line, no gridlines.

### 8.10 Paired bars (FacilityFlow "Task activity") — invited vs completed per day
- Two 3px bars per day: invited `--accent-tint`, completed `--ok-fill`, 2px apart. Legend chips at the top-right with coloured dots.
- Desktop only (Admin/Core). On mobile, replace with the dot matrix.

### 8.11 Status chip (HR "• Approved")
- 24px tall, `--r-pill`, `--raised` background, `1px var(--line)`, 6px dot + label `--fs-micro` `--ink-2`.
- Dense variant (in tables): soft background, no border, coloured text.

| Status | Dot / soft colour |
|---|---|
| Completed, Approved, Active | `--ok-fill` / `--ok-soft` |
| Pending, Expiring, Low balance, CC inactive | `--warn-fill` / `--warn-soft` |
| Email failed, Declined, No balance | `--bad-fill` / `--bad-soft` |
| Revoked, Expired, Paused, Archived | `--faint` / `--sunken` |

Always text plus colour. Never colour alone.

### 8.12 Progress chip (HR "5/10 tasks done")
`--sunken` pill with a checklist icon and "3 / 6 steps". Use for college setup (CC added, funded, first invite…).

### 8.13 Buttons
| Variant | Look | Use |
|---|---|---|
| Primary | `.ink-pill`, white text 500 | One per view: Invite, Approve, Register, Sign in |
| Secondary | `--raised`, `1px var(--line-strong)`, ink text | Export CSV, Resend, Copy link |
| Quiet | transparent, ink text, `--sunken` on hover | Cancel, filters |
| Danger | `--raised`, `--bad` text; the confirm step uses `--bad-fill` with white text at 600 | Revoke, Decline, Archive |
| Link | `--ink-2`, ↗ icon, underline on hover | "View all ↗" |
| Icon | circle, `--raised`, `1px var(--line)`, 20px icon | `···`, notifications, call, close |

Sizes: **md 44px** (default, everywhere), **lg 52px** (mobile primary at the bottom of forms), **sm 36px** (desktop tables only, never on touch screens). Horizontal padding 20px. Icon and label gap 8px.
Pressed: `transform: translateY(1px)` and the shadow drops one level. Disabled: 40% opacity, no shadow.
Loading: keep the width, swap the label for a 16px spinner plus "Sending…".

### 8.14 Segmented control (Zentra date range)
- Container `--sunken`, `--r-pill`, 4px padding. Segments 36px, `--fs-label` 500 `--ink-2`.
- **Active segment: `--raised`, `--sh-float`, ink.** Counts inside segments: "Pending 12" with the count in `--muted .num`.
- **Always one line, never wrapped.** From 1024px a control with 6 or more segments is tighter (`--s-2` padding, `--fs-micro`), so the seven Direct entries tabs fit at 1280px; when a row still doesn't fit (narrower screens, very large counts) it scrolls horizontally, with no visible scrollbar and a 32px fade only on the side where segments are hidden. **The selected segment is always fully visible:** on load, when the counts arrive, on resize and on selection, the row scrolls just enough to show it clear of the fade (the first segment at scroll 0, never clipped).
- Inside a card, control rows stack 12px apart (`--s-3`: tabs, then search and filters) with 16px (`--s-4`) before the list, empty state or error (`.col-tools`, `.de-tools`).
- Use for: CC invite filters, Approvals status, Registrations filters.

### 8.15 Inputs and forms
- **Filter pill for a long list** (`FilterPicker`): up to 12 choices the pill select; more, the same pill opens a dialog with the searchable option picker ("All …" first); picking closes it. E.g. the college filter on Direct entries.
- Input: 48px, `--raised`, `1px var(--line-strong)`, `--r-inner`, 16px horizontal padding, `--fs-body` (16px on mobile so iOS doesn't zoom).
- Label above: `--fs-label` 500 `--ink-2`, 8px gap. Hint below: `--fs-micro --muted`. Error below: `--fs-micro --bad` with an alert icon. The input border turns `--bad`.
- Focus: border `--accent` + `0 0 0 4px var(--accent-soft)`.
- Locked or read-only fields (the student's email, college, ticket): `--sunken` background, a lock icon on the right, `--ink-2` text.
- **Option picker** (`OptionPicker`, a searchable single choice: a student's college, an exception's college, a transfer's colleges): the chip picker's single-choice sibling. A fieldset with the label as its legend; the choice on top as a 44px `--sunken` row (a muted placeholder until something is chosen); a search field when there are more than 6 options; then the same scrolling list (max 240px) of native radio buttons with an optional muted hint per option.
- Validate as the user types for format fields (phone, membership ID) after the first blur. Keep `noValidate`, and handle errors the same way `useAction` does today.
- OTP: 6 boxes, 52×60px, `--font-mono` `--fs-num-md`, auto-advance, paste-to-fill, `autocomplete="one-time-code"`.
- Form width: max 520px. One primary button at the end, full width on mobile.
- **Chip picker** (a searchable multi-select: a DC's districts, a district's DCs): a fieldset with the label as its legend; the chosen items as removable chips (32px pills, `--raised`, × button per chip with "Remove {name}"); a search field when there are more than 6 options; then a scrolling list (max 240px) of native checkboxes with a muted hint per option ("9 colleges · 2 DCs"). A consequence the person should know before saving (a DC left with no district, a DC losing access, colleges left without a DC) goes under it as a `.form-warn` note (`--warn-soft`, ink text), never as an error.
- **Sticky save bar** (settings forms edited in place, e.g. Event settings): appears only while the form differs from what's saved. An `.ink-pill` bar, 56px, "Unsaved changes" on the left, [Discard] (transparent, white text) and [Save] (white pill, ink text) on the right. Mobile: full width above the tab bar; desktop: bottom centre, max 560px. The page gets extra bottom padding so the bar never covers the last field.

### 8.16 Lists
**List row** (FacilityFlow "Next to do"):
- Title `--fs-body` 500 ink. Subtitle `--fs-label --muted` as `College – District` or `email · 2 h ago`. Right side: status chip, value, or a chevron.
- Min height 60px, 14px vertical padding, `1px var(--line)` divider (not after the last row).
- The whole row is the tap target. Hover `--sunken` at 50% inside `--r-inner`.
- Row actions on mobile: one visible icon button plus `···` for the rest (never 4 buttons in a row).
- **At most one primary and one secondary action on a row.** Everything else (e.g. "Approve with a note…", "Copy link", "Resend") goes in the row's `···` menu.
- **Narrow screens:** the text column keeps at least 12rem. When chips and actions don't fit beside it, they wrap onto their own line under the text, right-aligned (`.lrow` wraps; `.lrow__main` is `flex: 1 1 12rem`).
- **Lists with tabs:** when every row is already loaded (one scope, at most a few hundred rows), count each tab in the browser. Otherwise use a read-only counts endpoint; never show counts for only the loaded page.

**Activity item** (FacilityFlow "Activity today"):
- Title ink (or `--ok` with a ✓ on the right when it's a completion). Meta `--fs-label --muted` "New registration · 1 h ago".

**Call DC** (a college's DCs are every DC of its district, all with the same rights):
- One DC with a mobile: the round call button (`tel:` link), labelled "Call DC: {name}".
- Two or more: one round button with a phone icon and a count badge (16px ink circle, white `--fs-micro`, bottom right) that opens a small sheet ("Call a DC", "{college} · 2 DCs, same rights") listing each DC as a list row: avatar, name, "District Coordinator · mobile", and their own call button.
- None: no button; the place shows "No DC" (a `--bad` chip where it blocks sales).
- Where it appears: the CC's header and "Balance is low" item, the funnel's stuck list, the Admin's Next to do, Districts rows, the Colleges list (Admin, when the CC has no mobile). Approvals instead names every DC of the district, each with their own call button, after "Requested by {DC who filed it}".

**People card with several DCs** (college page): one row per DC of the district, "District Coordinator · one of N for {district}", contact lines and a call button (none on your own row, which says "(you)"), then the CC. A district with no DC shows one row "No DC" with a `--bad` chip and what it blocks.

**Avatar** (initials only, no photos):
- 32px (lists) / 40px (headers), circle. Background from a hash of the email into 5 soft tints (`--accent-soft`, `--ok-soft`, `--warn-soft`, `--bad-soft`, `#F1ECFF`). Initials `--fs-micro` 600 `--ink-2`.
- Pending invites (email only): first two letters of the email.
- Stack: −8px overlap, 2px `--card` ring, then a `+12` pill (`--raised`, `.num`). Districts rows show at most two DC initials in a fixed 56px slot so every title lines up. Count badge (SugarCRM): 16px circle below the avatar, `--accent` or `--bad-fill`, white `--fs-micro`.

### 8.17 Tables (desktop ≥1024 only)
- No outer border and no vertical lines. Header row `--fs-micro --muted` 500, 40px. Body rows 52px, `1px var(--line)` between them.
- Numbers right-aligned `.num`. Status uses the dense chips.
- Sticky header inside the card. Row hover `--sunken` at 50%.
- **Below 1024px, every table becomes a list** (§8.16). Don't hide columns: pick the 2–3 fields that matter for the row title and subtitle.

### 8.18 Stage columns (SugarCRM) — desktop only
- Admin/Core college pipeline: one column per activation stage, each a card with a header (label + count), then list rows. Connectors between columns: 1px `--accent-tint` curves; red dashed (`--bad-fill`) where a college is stuck for more than 3 days.
- The selected stage header is a **black filled tile** (`.ink-pill` with `--r-inner`).
- Below 1024px, use the funnel plus a filtered list instead.

### 8.19 Dialogs and sheets
- Desktop: centred dialog, max 480px, `--raised`, `--r-sheet`, 28px padding, `--sh-float`.
- Mobile: **bottom sheet**, full width, top corners `--r-sheet`, 36×4px grab handle, `--sh-sheet`, max height 90dvh, scrolls internally. The primary action is pinned at the bottom.
- **Wide dialog / full-screen sheet** (multi-step flows such as bulk invite): max 720px on desktop; below 768px the sheet fills the screen (100dvh, no top gap) with the primary action pinned at the bottom above the safe area.
- The sheet's height follows the visual viewport (`dvh`), so with the on-screen keyboard open the pinned primary action stays visible.
- Backdrop `rgba(17,17,17,.32)` + `backdrop-filter: blur(4px)`.
- Keep the current Modal behaviour (Escape, backdrop click, return focus) and **add a focus trap**.

### 8.20 Toast (replaces the top-of-page `Notice` for success)
- `.ink-pill`, `--r-pill`, 48px, white text `--fs-body`. Icon on the left (✓ in `--ok-fill`, alert in `--bad-fill`). Optional action on the right ("Undo", "View"), underlined.
- Desktop: bottom centre, 24px from the edge. Mobile: just above the tab bar.
- 4s auto-dismiss (errors 8s), pauses on hover, `role="status"` (errors `role="alert"`). At most 2 at a time.
- Errors that block a form stay inline (§8.15). Toasts are for results.

### 8.21 Skeletons, empty and error states
- **Skeleton:** blocks shaped like the real content, `--sunken`, `--r-inner`. Number placeholders 40% wide × the number's line height. 1.4s shimmer (white at 40% sweeping across); with reduced motion, a static block. Never "Loading…" text.
- **Empty:** inside the card, centred, with `--s-6` above and below (so it never sits on the controls). A 40px `--sunken` circle with a 20px line icon, one sentence `--fs-body --ink-2`, one action. E.g. "No invites yet. Send the first one." + [Invite]. No illustrations.
- **Error:** `--bad-soft` card section, alert icon and short title in `--bad`, the message in `--ink`, then [Retry].
- **Paused banner:** a full-width `.hatch` card with a pause icon in a `--raised` circle, "Sales paused for this college by Admin", and the time in `--muted`.

### 8.22 Stepper (student status)
- Horizontal, 3 steps: **Invited → Registered → Check-in (19 Dec)**.
- Done: 20px ink circle with a white ✓. Current: 20px circle with a 2px `--accent` ring and an accent dot. Future: 20px circle with `.hatch`.
- Connector: 2px; solid ink between done steps, dashed `--line-strong` towards future steps.
- Labels `--fs-micro`, under each step.

### 8.23 Timeline grid (HR planner) — event day, after registration
- Rows = halls, columns = 30-minute slots. Day header cells are rounded (`--r-chip`, `--raised`); the current slot header is `--accent` with white text.
- Cells: `--card` with `--r-chip`, 4px gaps. Unavailable or break cells: `.hatch`.
- Sessions: bars spanning cells, `--r-inner`, coloured by track (`--c-1` to `--c-4`), a 32px white-at-20% icon circle on the left, title in white 500, a status chip on the right.
- "Now": 2px dashed `--accent` vertical line across all rows.
- Upcoming session within 30 min: an `In 15 min` chip. The next session card above the grid uses the soon card (§8.2).

### 8.24 Icons
- **Lucide** (`lucide-react`), stroke width 1.75, sizes 16 / 20 / 24. Colour inherits.
- Icons go with labels, never replace them, except for universal icon buttons (close, `···`, notifications), which need an `aria-label`.

### 8.25 Refresh ("Updated X ago" + a round Refresh button)
- **Manual refresh only; no auto-refresh anywhere** (no timer, no polling, no refetch on focus or on route change). A page's data loads when it opens, after the user's own actions, and when they press its Refresh.
- Every data page carries `UpdatedRefresh` in its page-header controls, before the page's primary button: "Updated 2 min ago" (`relative()`, exact time in the title) and a round `RefreshCw` icon button (`aria-label="Refresh"`). Pages: Overview (Admin, Core), Approvals, DC home, CC home, a college page, Colleges, Registrations (every role), Direct, Districts, People, Sales, Setup, Ticket types, Transfer balance, Audit, Event settings (disabled while there are unsaved changes, so it never discards them). The System check keeps its own **Run again** with "Last run X ago".
- Refresh reloads only that page's data (every card and on-demand list on it) plus the shell's badges: the Admin / Core pending top-ups badge and the CC's sales state. The badges otherwise load once when the app opens and after the user's own actions.
- The "X ago" text re-renders when the person comes back to the tab (`visibilitychange` / `focus`), never on a timer, and makes no request.
- The one automatic refresh is the **bounded refresh** after the user's own send (`apps/web/src/lib/boundedRefresh.ts`): a bulk invite, a single invite or resend that answered "queued", or Retry all failed. One counts-only request every 4 s while anything is queued, stopping when nothing is, when the sheet or list closes, or after 3 minutes (at most 45 requests). It is part of that action, not a refresh; after it, the list shows "N queued" and Refresh. A guard test lists every timer in the app.

---

## 9. Screens, by role

The real roles are Admin, LINK Core, DC, CC and Student (students use an invite link only, with no account). Money is the college "quota" (₹ allotted / spent / remaining). Seats issued is a plain count: there is no seat cap (the colleges' money limits are the only limit).

### 9.1 Student — `/register?t=…` (as built in batch 4, registration only since; mobile only, keep it light)
The portal is **registration only**: a student never sees a ticket ID, on this page or in any email or student API response. The ticket code is still generated and stored, and staff see it; tickets reach students later, outside the portal.

No staff shell: no nav, tab bar or account menu, and the route imports no staff code (about 15 KB gzip of JS and CSS on top of the shared entry). Header on `--bg`: "YESS 2026" wordmark on the left, the countdown chip on the right ("31 days · MBCET"; "Today" on the day; hidden after). One column, max 520px, 16px side padding (20px from 480px). Event date and short venue come from `GET /api/event/public` (no login).

**State A — form**
1. Title `--fs-display` "You're invited"; subtitle `--muted` "to YESS 2026 · 19 Dec · MBCET".
2. Invite card: the registration type (the ticket type's name), always, and the email and college when they're locked, as locked fields (`--sunken`, lock icon, `--ink-2`). The ticket type has no colour swatch here: its colour depends on every type's creation order, which a student can't read. A field the Admin made editable leaves the card and opens the form instead: the email as a prefilled email field ("Your confirmation goes to this address"), the college as an option picker prefilled with the invite's college.
3. Fields: first name (required, `autocomplete="given-name"`) and last name (optional, `autocomplete="family-name"`), mobile (`inputmode="tel"`, `autocomplete="tel"`), gender as 2×2 radio cards (four options, one long), food and year as full-width segmented controls (44px), department as six radio cards in two columns (the CSE card carries a muted hint line; Other opens an optional "Which branch?" field under the cards), IEEE membership ID only when the type needs it. Inputs are 16px. Each field is checked after its first blur with the server's own messages; the server still decides.
4. Submit: primary lg, full width, at the end (not sticky); a spinner with the width kept; disabled while sending.
5. Errors: a summary at the top (`--bad-soft`, ink text, `--bad` icon) listing each problem as a link to its field, focused when it appears; plus the message under each field. Nothing typed is lost.
6. Other states, each one card with one next step: expired ("This invite has expired. Ask your college coordinator for a new one."), revoked and unknown (their messages as before), used after the event ("already registered"), network error (Try again), loading (skeleton of the invite card and three fields). There is no paused state: a pause blocks new invites, never a registration.

**State B — registered** (after submit, and on every later visit to a used link until the event's day is over)
1. **Confirmation card = the loud card.** `--grad-insight` + `.grain`, `--r-card`, min height 380px (420px from 480px), grows with a long name. The card's heading is the page's `h1` and takes focus.
   - Top: two white glass chips with ink text ("YESS 2026", the registration type). White chips, not white text on glass: the top of the gradient is too light for white text.
   - Lower part: a ✓ in a 44px white-at-20% circle; "You're registered" (`--fs-title` 500); the name `--fs-num-lg` 500 white (wraps, never truncated); the college white at 86% (wraps); "19 Dec 2026 · MBCET, Thiruvananthapuram" at `--fs-label`, white at 86% (each part left out while unset).
   - **Contrast:** two scrims in `--scrim-rgb` (deep navy) sit behind the white text: one up from the bottom of the card, one behind the text block that grows with it. Measured on the rendered pixels (text hidden, every background pixel behind each line, worst case): every text element ≥ 5.6:1, a long three-line name included.
2. Under the card, by registration type (`requiresVerification` = the type needs an IEEE membership ID):
   - Needs verification: "We've received your registration. Next, we'll verify your IEEE membership. Once it's verified, your ticket will be emailed to {email}."
   - Otherwise: "We've received your registration. Your ticket will be emailed to {email} before the event."
   - On a revisit the sentence starts "You're already registered." instead of "We've received your registration."
   - Then, `--muted`: "You don't need to do anything else for now."
3. Stepper (§8.22), no dates: Invited ✓ → Registered ✓ → Membership verification (current) → Ticket emailed; without verification, Invited ✓ → Registered ✓ → Ticket emailed (current).
4. Footer, `--muted`: "Questions? Contact your college coordinator."
5. No copy, save, print, screenshot or QR: there is no ticket here. The used-link lookup returns exactly name, email, college, registration type, `requiresVerification`, date and venue; never the ticket code, phone, membership ID, gender, year or food.
6. A used link after the event's day: one card, "This invite has already been used." / "You're already registered."

### 9.2 CC — College coordinator (mobile first)
Tabs: **Dashboard · Registrations**. FAB: **Invite**.

```
YESS                              (32 days) (AK)
College of Engineering Trivandrum            ← display title (college short name)
Thiruvananthapuram · 3 invites need you      ← subtitle

┌ Money ─────────────────────────────── ··· ┐
│ ₹6,500 left            (▲ ₹2,000 today)  │  hero number
│ ≈ 13 member or 6 non-IEEE tickets        │  money → tickets (THE key line)
│ [██████████░░░░░░░░░░░] of ₹10,000       │  meter: spent solid / remaining hatched
└──────────────────────────────────────────┘
┌ Tickets ─────────────────────────────────┐
│ Issued   Completed   Pending             │  selectable stat row
│ 42       36          6                   │  tap → Registrations filtered
└──────────────────────────────────────────┘
┌ ◎ Next to do · 3 ─────────────── View all ┐
│ 2 emails failed           Retry   [Failed]│
│ 4 students haven't registered yet [Soon]  │
│ Balance is low — call your DC    (📞)     │
└──────────────────────────────────────────┘
┌ Bulk invite ─────────────────────────────┐
│ ▸ File format (columns · required · values)│
│ [ paste list ……………………… ] or [file chip ×]│
│ Ticket type for lines without one [seg]  │
│ [↑ Upload file]  or drop a file here     │
│ Download template [CSV] [Excel (.xlsx)]  │
└──────────────────────────────────────────┘
        ( ● Dashboard   Registrations )   (+)
```
- Hero: the "≈ N member or M non-IEEE tickets" line sits right under the number in `--fs-body --ink-2`. It's computed from the ticket-type prices.
- Low balance (under 20%): the meter turns warn and "Call DC" appears in Next to do.
- If invites are still pending in the last 48 h before the end of the event day (when every pending invite closes), Next to do may become the **soon card** (the loud card for this screen).
- **Registrations:** segmented control with counts `All 42 · Pending 6 · Completed 36 · Failed 2 · Revoked 1` (counted on the server), then list rows (avatar from email initials, email/name, chip, `···` → Copy link / Resend on a pending row, Resend confirmation on a completed one), 20 at a time with Load more.
- After Invite: the sheet closes and a toast says "Invite sent to ann@…" with a "Copy link" action.
- **Bulk from a file:** a **File format** `<details>` (a 1px `--line` box, open the first time and then closed, remembered per browser) with a small table (Column · Required · Accepted values; ticket type names from the live list) and notes; the paste area, or once a file is read a `--sunken` **file chip** (sheet icon, file name, "N rows read · ignored: …", × to remove); the default ticket type; **Upload file** (secondary button over a hidden native input; from 1024px inside a dashed drop zone, `--accent` outline and `--accent-soft` while dragging); **Download template** with two small secondary buttons (CSV, Excel). The preview's problem rows read "Row 7: …" with the file's row (or the pasted line) number; an unknown ticket type lists the accepted names. SheetJS (the spreadsheet reader) loads only when the sheet opens.

### 9.3 DC — District coordinator (mobile first)
Tabs: **Dashboard · Colleges · Registrations**. FAB: **Top-up** (on the college page).

1. Header: the DC's districts as the title ("Kollam", "Thiruvananthapuram & Kollam"; "Your districts" when there are more than two, named in the subtitle), subtitle "4 colleges need a call". A DC with no district gets a clear empty state ("You don't cover a district yet…").
2. Bare stat row: **Colleges active 9 / 12** (fraction style) · **Completed 358** · **Pending top-ups 2**.
3. **Activation funnel** (§8.7), the major card. Selecting a stage filters the list below it.
4. **Needs a call**, an attention stack (§8.3): inactive CC, ₹0 balance, failed emails, waiting top-up. Each item has a round call button.
5. Top 5 / bottom 5: minor cards with a tick meter per college (§8.6).
6. **Colleges list:** row = college name, `CC name · ₹ left`, tick meter, status chip.
7. **College page order:** header (name, "district · DCs: …", Call CC button) → money meter card → People (every DC of the district and the CC, §8.16 People card) → tickets by type (hero stat card breakdown; its header holds "Revoke a pending invite…" and "View registrations") → Top-up FAB → top-up history list. **View registrations** (DC and Core): an on-demand list, nothing fetched until pressed. From 768 px it expands inside the Tickets card under a 1 px `--line` divider and the button reads "Hide registrations"; below 768 px it opens as a bottom sheet (§8.19). Inside: the segmented tabs with the card's counts and the search in one `inv__tools` row, ListRows (initials avatar, name or email, "Completed 15 Nov" / "Invited 14 Nov", ticket type and status chips), skeleton rows, §8.21 empty and error (Retry), and ListFooter's Load more (20 per request).

### 9.4 LINK Core (desktop first, works on mobile)
Nav: **Overview · Approvals (badge) · Registrations · Colleges · Direct** (the Admin's Direct page, §9.5, without Revoke or Open registration; on a college page Core's CC `···` holds Add CC and Fix email, and the floating Top-up button (also the Admin's) opens a direct top-up: amount with the after-hint, then a confirm step).

```
┌──────────────────────────────── 12 cols ────────────────────────────────┐
│ Overview                                        [Updated 2 min ago ↻]   │
│ 3 approvals need attention                                              │
├───────────────────────────────┬─────────────────────────────────────────┤
│ SOON CARD (8 cols)            │ Completed (4 cols)                       │
│ 3 top-ups waiting · oldest 5h │ 2,184 of 2,610 (▲ 128 today)             │
│ [Approve ₹5,000 · CET] [Open] │ ── IEEE member   1,402  [striped c-1]    │
│                               │ ── Non-IEEE        782  [striped c-3]    │
├───────────────────────────────┴─────────────────────────────────────────┤
│ Activation funnel (12 cols, §8.7)                                       │
├──────────────────────┬──────────────────────┬───────────────────────────┤
│ Districts (tick bars)│ Busiest days (dots)  │ Completed over time (step)│
└──────────────────────┴──────────────────────┴───────────────────────────┘
```
- The countdown is in the top bar (§7), not in this header.
- When there are no approvals, the soon card is replaced by the bare stat row and the completed card takes the full width.
- **Approvals page:** segmented `Pending 3 · Approved · Declined`. Rows: college, DC, amount (`.num` 500), age ("5 h ago" in `--warn` after 4 h), [Decline] [Approve] inline. Decline opens a small inline note field, as it does today.
- Registrations: desktop table plus Export CSV (secondary). On mobile, a list.

### 9.5 Admin (desktop first)
Nav: **Overview · Approvals · Colleges · Registrations · People · More ▾** (Direct, Sales, Districts, Ticket types, Audit, Transfer balance, Event settings, System check, Setup).
Mobile tabs: Overview · Approvals · Colleges · Registrations · More (sheet).

1. Header: "Overview", subtitle with the attention count (the countdown stays in the top bar, §7).
2. **Health strip:** one row of status chips. System check ✓ · Reconciliation ✓ · 2 colleges paused · Direct channel open. A failing chip turns `--bad` and links to its page.
3. Row (8 + 4 cols):
   - **Money hero card:** allotted (hero), spent / remaining breakdown rows with striped bars, Direct channel line.
   - **Seats:** the seats issued as a plain number (no fraction, meter or "left": there is no seat cap) and "N completed, N pending completion".
4. **Next to do**, an attention stack: waiting top-ups (oldest first), then **districts without a DC** that hold colleges ("{N} colleges affected", a `--bad` "No DC" chip, opens Districts), then colleges with failed emails, no CC or no funding, each with Call DC.
5. Everything from Core's overview (funnel, districts, busiest days, step line). Paired bars replace the step line on Admin.
6. **Insight card** (the loud card): rotating rule-based insights.
7. **Activity feed** (minor card) from `audit_log`, the last 10 items, "View all" → Audit.
8. **Event settings › Student form** (4-col card under Seats): a lead line, Email and College each as a two-segment control (Locked | Editable) with a one-line hint of what it means, saved with the page's sticky save bar; then **Exceptions**: a ListRow per college ("Email: Editable · College: Inherit (locked)", `···` Edit / Remove), an empty state, and [Add exception] (a dialog: option picker for the college, then each field Inherit | Locked | Editable, with what Inherit means now). The Admin's college page has a small **Student form** card: each field's effective state as a chip (Editable `--warn`, Locked neutral) with "(everyone)" or "(this college)", and Edit exception ↗ (opens the dialog on Event settings).
9. **Transfer balance** (`/admin/transfers`, More): PageHeader "Transfer balance" / "Move unspent balance from one college to another". 8 + 4 cols: **New transfer** card (From and To option pickers side by side from 768px, each with "₹X left of ₹Y · spent ₹Z" under it in `--ink-2`; the amount field with a ₹ prefix and small secondary quick chips ₹1,000 · ₹5,000 · All ₹X; an "After transfer" `--sunken` panel with two breakdown lines "₹A → ₹B left" and "≈ N tickets"; optional reason; [Transfer ₹X] primary, disabled until valid) → a confirm dialog with the same panel → a toast. Over the source's balance: the amount's error ("More than A's ₹X left"). **History** card: ListRows (amount as `StatNumber` money, "A → B", "by X · 2h ago · “reason”"), Load more, an empty state. On a college page the money history card becomes "Top-ups and transfers", with "Transfer in from A" / "Transfer out to B" rows.
10. Utility pages under More: re-skin only, using §8.15 forms, §8.16 lists and §8.17 tables. No redesign.
11. **DCs and districts:** People shows a DC's districts as chips (or "No district" in warn), and `···` → Edit districts. Districts rows show the district's DCs (avatar stack, names, Call DC), college count, completed of issued and a "No DC" chip (`--bad` when it has colleges); `···` → Assign DCs; the stat row includes "Without a DC". Add college picks only a district, with a live "Managed by: …" hint (`--warn` text when the district has no DC). A college's `···` has **Change district** (replaces "Reassign DC"): a dialog with the DCs now → after (a `--sunken` panel with an arrow) and a sentence naming who loses access, who keeps it (a DC of both districts) and who takes over. The Setup guide runs Districts → DCs with their districts → Colleges → a DC for every district with colleges → CCs → ticket types → Core.

---

## 10. Motion

- Default transition: `var(--t-base) var(--ease)` on background, colour, box-shadow and opacity. No layout animation on lists.
- Numbers count up from 0 on **first** load of a dashboard only (600ms). Never on refresh or filter change; there the number crossfades.
- Bars and meters grow from 0 on first load (`--t-slow`), staggered 40ms per bar.
- Sheets slide up at 280ms `--ease`. Dialogs fade and scale from 0.98. Toasts slide up 8px and fade.
- Tooltip and segment changes: `--t-fast`.
- `@media (prefers-reduced-motion: reduce)`: turn off count-up, bar growth, shimmer and carousel auto-advance. Keep the fades at `--t-fast`.

---

## 11. Accessibility

- Global `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. On ink pills, `outline-offset: 3px`.
- Every touch target is at least `--tap` (44px). The 36px buttons are desktop-only.
- Status is never shown by colour alone (chips have text; funnel and charts have tooltips and a hidden table).
- Selectable stat rows and segmented controls use proper tab or radio semantics.
- Charts have `role="img"` with an `aria-label` summarising the data ("Busiest day: Wednesday, 214 registrations").
- Dialogs and sheets trap focus. The toast region is `aria-live="polite"`.
- Respect `env(safe-area-inset-*)` for the tab bar, FAB and sheets.

---

## 12. Don'ts

- No AI prompt boxes, chat orbs or "Ask me anything". Insights are rule-based text.
- No photos. Initials avatars only.
- No left icon rail. Top nav on desktop, bottom tab bar on mobile.
- No pie, donut or half-donut charts.
- No glassmorphism, except the glass chip on loud gradient cards.
- No more than one loud card (insight / soon / ticket) per screen.
- No accent-blue buttons. Blue is for data and selection only.
- No uppercase or letter-spaced labels. No emoji in the UI.
- No font weight below 400 (except the insight-card number) and none above 600.
- No hard-coded colours, radii, shadows or spacing in component CSS. Tokens only.
- No more than one primary button per view.
- No hidden table columns on mobile. Convert to lists.
- No "Loading…" text. Use skeletons.
- No success messages at the top of the page. Use toasts.

---

## 13. Copy

- Number first, then what it means: "3 invites need you", not "You have 3 invites that need attention".
- Short, sentence case, no exclamation marks.
- Relative times for recent things, dates for anything older than yesterday.
- Money always with ₹ and en-IN grouping.
- Actions are verbs: Invite, Approve, Retry, Call DC, Copy link.

---

## 13a. Email
Every email the portal sends uses **one shared layout and a small set of blocks** (`apps/api/src/email/layout.ts`), matching `docs/email/yess-email-mock.html`. Templates (`apps/api/src/email/templates.ts`) only list blocks with their wording (`email-templates.md`); nothing copies the layout. Preview every email with `node scripts/email-preview.mjs` in `apps/api` (HTML, text, and Chrome screenshots at 600 and 375 px).

**Layout**
- Page background `#EEEEEC`; a centred column, max 560 px, 32 px top and bottom, 16 px sides.
- Logo above the card, left-aligned, 128 px wide, `alt="IEEE YESS 2026"`: `/email/yess-logo@2x.png` on the environment's own site (absolute URL from `BETTER_AUTH_URL`; `Cache-Control: public, max-age=86400`).
- The card: `#FFFFFF`, 1 px `#E4E4E1` border, 16 px radius, padding 36 / 36 / 32 px (24 px all round below 480 px).
- Footer under the card, 12 px `#8C8C8C`: "{event name} · {date, e.g. 19 Dec 2026} · {MBCET, Thiruvananthapuram}" (each part only when set in Event settings) / "IEEE LINK · IEEE Kerala Section" / "This is an automated email. Please don't reply."
- A hidden preheader per email (the inbox preview line; never a code or a token).

**Blocks**
| Block | Look |
|---|---|
| Title | 24 px / 600, `#111111`, letter-spacing −0.3 px; it restates the subject (not in the plain text) |
| Paragraph | 15 px / 1.6, `#3A3A3A`; bold runs `#111111` / 600 (e.g. the college in a top-up email) |
| Detail rows | label `#6B6B6B` 14 px left, value `#111111` 14 px / 500 right, 12 px rows, 1 px `#EDEDEA` dividers between rows |
| Big number | 40 px / 600, the ₹ at 24 px `#6B6B6B`, and a 14 px `#6B6B6B` caption line under it |
| Code box | `#F5F5F3`, 12 px radius, monospace 34 px / 600, letter-spacing 10 px; the code without spaces |
| Button | a black `#111111` pill, white 15 px / 600, padding 14 × 28 px; bulletproof (the link inside a table cell with the same background). At most one per email |
| Note | 13 px / 1.5, `#6B6B6B` (how long a link or code works, small print) |

**Rules**
- Fonts: the system stack only (`-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`; monospace for the code). No web fonts.
- Email-safe HTML: table layout, inline styles (one small `<style>` in the head only for the narrow-screen padding), `<meta name="color-scheme" content="light">` and `supported-color-schemes`; no external CSS, scripts, SVG, base64 images or attachments.
- Every dynamic value is escaped by the blocks, in one place; templates pass plain strings.
- Plain text for every email, from the same blocks; it reads exactly as `email-templates.md`.
- Under 60 KB of HTML per email (tested); student emails never carry a ticket ID (tested).

## 14. Implementation

```
apps/web/
  public/fonts/            Geist-Variable.woff2, GeistMono-Variable.woff2
  src/styles/
    tokens.css             §3
    base.css               reset, body (--bg, --font-sans, --fs-body, --ink), :focus-visible, .num
    patterns.css           §4
    components/*.css       one file per component, BEM names (.stat__label, .meter__fill--warn)
  src/lib/format.ts        §6 helpers: count, money, compact, percent, delta, relative
  src/components/ui/       Button, IconButton, Card, StatRow, StatNumber, DeltaPill, StatusChip,
                           ProgressChip, Meter, TickMeter, Funnel, DotMatrix, StepLine, PairedBars,
                           SegmentedControl, ListRow, ActivityItem, Avatar, AvatarStack, AttentionStack,
                           InsightCard, SoonCard, Toast(+provider), Sheet/Modal, Skeleton, EmptyState,
                           Countdown, Stepper, RegistrationCard, TopNav, TabBar, Fab, PageHeader
```
- Keep the existing BEM-ish naming. Move CSS out of the "Phase N" sections of `styles.css` into component files **as each component is re-skinned**, not as a separate refactor.
- No chart library. Every chart in §8 is plain SVG or divs.
- One new dependency for icons (`lucide-react`), and SheetJS (`xlsx` 0.20.3 from cdn.sheetjs.com, pinned; not the outdated npm 0.18) for bulk-invite spreadsheets, lazy-loaded by the bulk sheet only. The QR library waits until the check-in decision.
- Replace `Stat` (Dashboard.tsx), `.money-grid`, `.big-number` and `.meter` with `StatNumber` and `Meter`. Replace the nine button classes with `Button` / `IconButton`.
- Data that needs new read-only endpoints (status counts, today vs yesterday, per-day, activation funnel, next to do) is read fresh on every load (signed-in responses are `private, no-store`). Until an endpoint exists, the card it feeds doesn't render. No placeholder numbers.

### Re-skin checklist (every page; a page is done only when all of these hold) — complete for every page after batch 4
- **PageHeader:** display title (`--fs-display`, weight 400) and a subtitle phrased as a number plus what needs doing. No subtitle if nothing needs attention. No 700-weight text anywhere.
- **Width:** full container width on desktop (no 720px column); a 12-column grid when there's more than one card; the rounded frame at ≥1280, the same on every page.
- **Numbers first:** pages with countable data open with a bare stat row (§8.4).
- **Numbers:** all through `StatNumber` / `format.ts` (en-IN, tabular). Money: ₹ at 60% size in `--muted`.
- **Buttons:** only `Button` / `IconButton`: ink-pill primary, pill shapes, 44px minimum. No flat rectangles, no green or coloured buttons.
- **Links:** no blue links. `--ink-2` with ↗, or whole-row links.
- **Filters:** `SegmentedControl` (with counts) or a toolbar row (search, pill dropdowns, removable chips, "Clear all"), never a labelled form grid.
- **Status and lists:** `StatusChip` for status, `ListRow` for lists, desktop tables per §8.17 and lists below 1024px (never hide columns).
- **States:** loading = skeletons shaped like the content; empty = §8.21 with a next action; error = §8.21 with Retry; success = a toast, never a top-of-page notice.
- **Dialogs:** `Dialog` (centred on desktop, bottom sheet below 768px, §8.19) with a focus trap.
- **Proof:** screenshots at 375 and 1280, compared with the refs. "Old page, new colours" = not done.

**Legacy wrapper:** gone (batch 4). Every page is on the design system; `styles.css` and the `.legacy` scope are deleted. `/status` redirects to the System check.

### Rollout order
1. Tokens, fonts, light-only, `patterns.css`, Playwright screenshots at 375 and 1280 for every role.
2. Primitives (§8.1–8.24 as needed) and the toast provider.
3. Shell: top nav, More menu, tab bar, FAB, countdown, frame, Core's approvals badge.
4. Re-skin: Student → CC → DC → Core → Admin utilities. Markup and CSS only.
5. Read-only endpoints → new cards (funnel, change pills, dots, step line, next to do, Admin overview, insights).
6. Event day: QR (after the check-in decision), check-in, timeline grid.

---

## 15. Decisions log

| Decision | Status |
|---|---|
| Light only; dark mode removed for now | Decided |
| Geist + Geist Mono, self-hosted, on every page including `/register` | Decided |
| Accent `#2F5BFF` (Zentra-style blue). If YESS gets an official brand colour, change only the `--accent-*` tokens | Decided |
| Primary buttons are black ink pills, never accent | Decided |
| Student funnel dropped; the college activation funnel is used instead | Decided |
| CC stage columns → segmented tabs with counts on mobile; columns only on desktop | Decided |
| Initials avatars, from the email for pending invites | Decided |
| Activity feed beyond Admin | Not doing |
| CC "ask DC to revoke" request | Not doing; failed-email card + phone call |
| Timeline grid | After registration closes (needs halls and sessions data) |
| Status text tokens darkened for contrast: `--ok` #146F4B, `--bad` #A93A23 (`*-fill` unchanged); long error text in `--ink` | Decided |
| Activation funnel stages are cumulative (each = reached it and every earlier stage); skipped stages go to "Needs a call" | Decided |
| Venue: "MBCET" in chips and on mobile, "MBCET, Thiruvananthapuram" on the student confirmation card, in the confirmation email and the two-line countdown, full name only in emails and `title` | Decided |
| Countdown only in the top bar: two lines ≥1280px, chip below; "Today" in `--ok`; hidden after the event | Decided |
| ListRow wraps chips/actions under the text below 12rem; one primary + one secondary per row, the rest in `···`; 4-stat rows are 2×2 on phones; an invite list's tab counts come from the server with its first page of 20 (Load more for the rest; 20 Nov 2026, after 3,707 Direct invites took the load-everything list past 30 s) | Decided (batch 1 findings; changed 20 Nov 2026) |
| Bulk invite stays all-or-nothing; a "Remove the problem rows" helper edits the list and checks again. Email progress after creating comes from re-reading the invite list | Decided (batch 2) |
| CC lists search by email and ticket ID only; avatars use email initials (CCs don't see student names) | Decided (batch 2) |
| Tick meters always show completed of issued; money only in meters, money cards and "₹X left" text | Decided (batch 3) |
| "Issued" (pending + completed) everywhere, including CC Registrations; revoked and expired only in their own tabs | Decided (batch 3) |
| Disabled FAB at 40% that still opens its explaining sheet; soon card may hold 3 compact rows + "+N more"; change pills only with per-day data for the scope | Decided (batch 3) |
| Ticket-type colours fixed by creation order (`--c-1`, `--c-3`, `--c-2`, `--c-4`, `--c-5`) | Decided (batch 3) |
| A used invite link shows the registration again (exactly name, email, college, registration type, `requiresVerification`, date and venue; `no-store`), until the event's day is over; then "already registered" | Decided (registration only) |
| **Registration only:** students never see a ticket ID (page, emails, student API responses). The ticket code stays generated, stored and staff-visible; tickets go to students later, outside the portal. The ticket card, its notches, Copy ticket ID, Save ticket (print) and the QR slot are gone | Decided (registration only, 18 Nov 2026) |
| `/status` (old public status panel): nothing used it; it redirects to `/admin/system-check`. `/api/health` stays | Decided (batch 4) |
| Translucent colours in component CSS go through channel tokens (`--white-rgb`, `--ink-rgb`, `--scrim-rgb`) and `--on-dark`; only mask stops stay literal | Decided (batch 4) |
| Every page on the design system; legacy CSS deleted | Done (batch 4) |
| **DCs are assigned to districts** (many-to-many); a college's DCs are its district's DCs, equal rights. Call DC: one DC calls directly, two or more open a sheet; Approvals names every DC with a call button. Change district replaces Reassign DC | Decided (DC districts, 18 Nov 2026) |
| **Editable invite fields:** the Admin decides per field (email, college), for everyone with per-college exceptions; an editable field leaves the locked invite card and becomes a form field; a single choice from a long list is the option picker (§8.15), the chip picker's sibling | Decided (registration updates, 18 Nov 2026) |
| **Transfer balance** is its own Admin page under More (not a dialog on a college): two colleges, an amount with quick chips, an "After transfer" preview and a confirm dialog; transfers join a college's money history | Decided (registration updates, 18 Nov 2026) |
| **No seat cap:** seats issued is a plain number wherever it shows (Seats card, Sales, System check); no "of 3,300", meter, "left" or seats insight; the Event settings Seats card is gone | Decided (registration updates, 18 Nov 2026) |
| **Bulk invite from a spreadsheet:** .csv / .xlsx / .xls / .ods parsed in the browser (SheetJS lazy-loaded, first sheet, text only), into the same preview with row numbers on every problem; a format guide and CSV / Excel templates built from live data; the paste flow is unchanged | Decided (registration updates, 18 Nov 2026) |
| **Emails:** one shared layout and blocks for every email (logo, white card, footer, preheader), from `docs/email/yess-email-mock.html`; the wording stays as in `email-templates.md` (the mock's sample wording is not used), each email's title restates its subject | Decided (email template, 18 Nov 2026) |
| **On-demand lists:** a list a page doesn't need on open (a college's registrations) loads only when its button is pressed, expands inline on desktop and opens as a bottom sheet on phones, 20 rows per request from the server | Decided (DC college registrations, 19 Nov 2026) |


### Website students and Handovers

Website students uses a compact heading with the college name and a list toolbar with Waiting and Done.
When entries are ready, the count and Request final confirmation share that toolbar. The list uses rows on
desktop and cards on mobile. Record payment appears in the row where available. Expanded student details
group contact actions and put the collected amount, date, correction and history under Payment details.

Handovers puts the view tabs and a bounded College filter in one toolbar. Each batch has one row with
college, submitter, submission time, pending count, amount and Review. The same fields stack on mobile.
Review opens a right-side drawer on desktop and fills the mobile viewport. The student list and transfer
are side by side in the desktop drawer. The transfer follows the list on mobile. The pinned decision
footer shows the projected unapplied amount, the selection-specific Accept action and Return selected.
