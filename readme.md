# YouTube & Instagram Reel Progress Indicator

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Target Browser](https://img.shields.io/badge/Browser-Brave%20%7C%20Chrome%20%7C%20Edge%20%7C%20Chromium-orange.svg)](https://brave.com/)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(Pure%20Vanilla%20JS%2FCSS)-blue.svg)](#)
[![Permissions](https://img.shields.io/badge/Permissions-storage-success.svg)](#)

A lightweight, zero-dependency Manifest V3 browser extension for **Brave** (and any Chromium-based browser) that displays real-time playback percentage and a compact progress bar across both **YouTube** (videos, Shorts, live streams, embeds) and **Instagram Reels**.

---

## Features

### YouTube (`youtube.js` + `youtube.css`)
- **Docked in Header by Default**: Sits unobtrusively in YouTube's masthead (`#end #buttons`, immediately left of `+ Create`), keeping video playback unobstructed.
- **Pure Percentage + Bar**: Displays watched percentage (e.g., `24.3%`) or `LIVE` for live streams with a thin red progress fill underneath.
- **Supports All YouTube Players**: Works on `/watch`, `/shorts`, `/live`, and `/embed` across SPA navigations.
- **Drag-and-Drop + Reset**: Drag anywhere to switch to floating mode (`localStorage` key `yt-progress-indicator-pos`); double-click to snap back into the header.

### Instagram Reels (`instagram.js`)
- **Minimalist Progress Bar Pod**: Displays just the clean progress bar inside a dark translucent capsule (no percentage text clutter), positioned right next to the top-right edge of the active reel.
- **Route-Aware Visibility**: Automatically appears on `/reel/...` and `/reels/...` routes when an active `<video>` is in the viewport and hides elsewhere.
- **Shadow DOM Isolation**: Rendered inside a closed Shadow DOM (`#rpi-extension-host`) so Instagram styles never affect the indicator and extension styles never affect the page.
- **Smooth Tracking**: Scores preloaded reel `<video>` elements by viewport intersection area, center proximity, and playback state, updating smoothly via `requestAnimationFrame`.
- **Drag-and-Drop + Reset**: Drag anywhere to save custom coordinates in `chrome.storage.local` (`rpi_position`, with `localStorage` fallback), or double-click to snap back next to the reel.

---

## Installation (Unpacked)

1. Open `brave://extensions/` (or `chrome://extensions/`) in your browser.
2. Toggle **Developer mode** in the top-right corner to **ON**.
3. Click **Load unpacked** and select:
   `c:\CODE PLAYGROUND\PROJECTS\brave extensions\youtube-progress-indicator`
4. If you previously loaded this extension (or the separate Instagram Reel extension), click **Reload** on this extension and remove the old separate Instagram extension to avoid duplicate overlays.

---

## Usage

- **YouTube**: Open any video or Short on [youtube.com](https://www.youtube.com). Look next to `+ Create` in the top-right header (or wherever you dragged it). Double-click to re-dock to the header.
- **Instagram**: Open any Reel on [instagram.com/reels](https://www.instagram.com/reels/). The compact progress-bar pod appears right next to the top-right side of the reel. Drag to reposition; double-click to snap it back next to the reel.

---

## File & Project Structure

```text
youtube-progress-indicator/
├── icons/              # Extension icons (16x16, 32x32, 48x48, 128x128, 512x512)
├── manifest.json       # Manifest V3 config with YouTube and Instagram content scripts
├── youtube.js          # YouTube header docking, drag-and-drop, and playback tracking
├── youtube.css         # YouTube header pill, floating glassmorphism, and dragging styles
├── instagram.js        # Instagram Reels detection, Shadow DOM UI, and rAF progress tracking
├── scripts/
│   └── generate_icons.py
└── readme.md           # Documentation and setup guide
```

---

## Permissions & Privacy

- `storage`: Used exclusively by `instagram.js` (`chrome.storage.local`) to persist your custom dragged position across sessions.
- **100% Client-Side**: Zero external network requests, zero background service workers, and zero telemetry.
