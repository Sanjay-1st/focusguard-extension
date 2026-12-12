# FocusGuard

A Chrome extension (Manifest V3) that blocks or time-limits distracting websites, with a visual countdown.

## What it does
- Add a site from the popup — either **block it entirely** or **limit it to 5 minutes/day**
- Auto-detects the domain of your current tab for quick adding
- Tracks time spent per domain via a background service worker
- Once the daily limit is hit, the tab is redirected to a block page that says why and shows a quote
- Options page for managing rules beyond the popup's quick-add list

## Permissions used
- `tabs` — detect and track the active tab's domain
- `storage` — persist blocked/limited site rules and usage stats locally
- `alarms` — trigger the block once a site's time limit is reached
- Content script on all `http`/`https` pages — show the floating countdown on limited sites

## How to load it (development)
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select this folder

## Files
`manifest.json` sits in the root; everything it points to is in `src/` and `icons/`.

- `src/background/` — service worker: tracks active tab time, triggers blocking
- `src/content/` — `widget.js`, the floating countdown shown on limited sites
- `src/shared/` — limit, website names, time format, colors and dark mode
- `src/popup/` — toolbar popup for adding sites
- `src/options/` — options page: menu and totals (`options.js`), rules table (`rules.js`), gauges and time table (`gauges.js`), history chart (`chart.js`), quotes (`quotes.js`), styles (`options.css`)
- `src/blocked/` — the page shown when a site is blocked
- `icons/` — extension icon
- `tests/` — automated tests; run them with `node --test`

## Status
Functional, Manifest V3 compliant. Not yet published to the Chrome Web Store.

## Versioning
This project follows [Semantic Versioning](https://semver.org/), matching the version declared in `manifest.json`. See `CHANGELOG.md` for release history.
`v2.1.0` is the preserved baseline captured before any further improvements.
