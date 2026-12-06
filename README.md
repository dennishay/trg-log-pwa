# TRG LOG — Offline-First Body-Map Workout PWA

A lightweight, zero-dependency, offline-first Progressive Web App (PWA) for iPhone and desktop that pairs an interactive anatomical muscle body map (ported from [InlitX/GymMane](https://github.com/inlitx/gymmane)) with a 4-tab Google Sheets workout ledger (`TRG LOG v2`) synced via Google Apps Script (`apps-script/Code.gs`).

## Features

- **100% Offline on iPhone:** Service Worker (`sw.js`) caches the entire UI and SVG body map; workouts save immediately to local `IndexedDB` in Airplane Mode and auto-sync once back online.
- **Interactive 14-Muscle SVG Body Map:** Front & back anatomical views shaded dynamically by per-muscle recovery hours (`Recovering`, `Ready`, `Overdue`). Tap any muscle to filter exercises.
- **36-Hour Cycle & Bodyweight Fallbacks:** Dedicated schedule tabs with automatic restart-ramp target calculations (`60% / 75% / 100%`).
- **5-Set Logger + Live Epley 1RM + Rest Timer:** Pre-populates previous sets, calculates live 1RM (`((reps / 30) + 1) * weight`), tracks rest intervals (`60s / 90s / 120s`), and supports optional Google Form backup prefill URLs.
- **Zero Lock-In:** Your personal Google Sheet remains the permanent source of truth; no credentials or workout data are stored in this repository.

## Setup (Google Sheet + Apps Script)

1. Create your 4-tab Google Sheet (`DASHBOARD`, `EXERCISES`, `LOG`, `CONFIG`).
2. Open **Extensions -> Apps Script**, paste [`apps-script/Code.gs`](apps-script/Code.gs), and deploy as a **Web app** (*Execute as: Me*, *Who has access: Anyone*).
3. Paste the `/exec` Web App URL into `CONFIG!B7` on your sheet, then open the generated `CONFIG!B9` setup link on iPhone Safari and tap **Share -> Add to Home Screen**.
4. Optionally import a local JSON seed file offline under the **Sync / Setup** tab.

## License

Code is licensed under [GPL-3.0](LICENSE) (matching `InlitX/GymMane`); see [CREDITS.md](CREDITS.md) for SVG geometry attribution.
