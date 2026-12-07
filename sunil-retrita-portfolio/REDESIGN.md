# Portfolio redesign

The original navy, blue and violet palette, with a new layout: an achievements map in the hero, projects as live "holdings", a term sheet for recruiters, and a 3D gallery room on the projects page.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

## What changed

### New
- **Achievements map** (`components/metro-map.tsx`, data in `lib/milestones.ts`): Education, Work, Leadership and Awards are each a transit line, milestones are stations (evenly spaced in date order), and every line runs into a "Now" interchange. Hover, tap or use the arrow keys. The legend highlights one line, and small trains run along each line. Phones get a vertical map with labels beside each station.
- **Gallery room on /projects** (`components/project-gallery.tsx`): one project per wall of a 3D room. Drag, swipe, use the arrow keys or a trackpad swipe, and the room turns through the corner onto the next wall. Each wall has the project's image framed, and a plaque with its status, figures, stack and links. Below the room is a plain index of every project. The URL hash follows the wall, so `/projects#toke-taxi-app` opens on Toke.
- **Term sheet**: role, study, what has shipped, qualifications and focus in one panel beside the name.
- **Ticker tape** (`components/ticker-tape.tsx`): real project facts. It speeds up with scroll velocity and reverses when you scroll up.
- **Holdings** (`components/holding-viz.tsx`, `components/tilt.tsx`): every project card runs a live visual:
  - GBP/USD reads the real test-period data from `public/demo/gbp_usd_interest_rates.csv` and overlays the naive forecast. Hover for the daily error. The MAE shown is computed in the browser and matches the 0.0048 in the write-up.
  - Churn draws the real cancellation rates by account age against the 18.1% average.
  - Proof of Delivery animates scan, sign and delivered.
  - Jarvis shows a voice waveform stamped "Closed on evidence".
  - Toke shows a taxi on a route (illustration), the BCU site scrolls on hover, and FutureBite shows the podium.
  - Cards tilt and light their border under the cursor (mouse only, off with reduced motion).
- **Track record** (`components/track-record.tsx`): one rail that fills as you scroll. Module lists fold into "Modules (n)".
- **Command palette** (`components/command-palette.tsx`): press ⌘K or Ctrl+K, or use "Jump to" in the nav, to reach any section or project, copy the email, open LinkedIn or request the CV.
- **Copy-email button** in Contact.
- **Link preview image** (`app/opengraph-image.tsx`): generated at build time, so LinkedIn, WhatsApp and X show a proper card.

### Changed
- `app/globals.css` keeps the original palette (#07090f ground, blue #6387ff, violet #9a7bff, the blue-to-cyan gradient text) and the original Inter display type. JetBrains Mono is used only for figures and tickers.
- Fonts are self-hosted from npm (`@fontsource…`) in place of `next/font/google`, so builds no longer depend on reaching Google Fonts.
- The name reads "Sunil Mangtani Retrita" everywhere (the footer said "Sunil Retrita" before). The employer reads "Southco Inc." everywhere.
- The intro splash is removed, so the content shows at once. "Focus areas" is merged into About.
- A skip-to-content link, visible focus rings and `lang="en-GB"` are added.

### Removed
- `components/intro-overlay.tsx`, `lib/intro.ts`, `components/project-card.tsx` (replaced by the gallery)

### Unchanged
- Project pages, the GBP/USD Pyodide demo, project data in `lib/projects.ts` and all images.

## To check before going live
- Milestone dates in `lib/milestones.ts`: where only the year is known, only the year is shown.
- "Request CV" still opens an email. To offer a download, add `public/cv.pdf` and point `CV_MAIL` in `components/command-palette.tsx` at it.
- Add a GitHub link if you want one: your toolkit mentions GitHub.
