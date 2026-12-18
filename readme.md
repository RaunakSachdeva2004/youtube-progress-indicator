# YouTube & Instagram Reel Progress Indicator

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Target Browser](https://img.shields.io/badge/Browser-Brave%20%7C%20Chrome%20%7C%20Edge%20%7C%20Chromium-orange.svg)](https://brave.com/)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(Pure%20Vanilla%20JS%2FCSS)-blue.svg)](#)
[![Permissions](https://img.shields.io/badge/Permissions-storage-success.svg)](#)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](#)

A lightweight, zero-dependency Manifest V3 browser extension built for **Brave** (and any Chromium-based browser) that tracks real-time video playback progress across both **YouTube** and **Instagram Reels** in a single extension.

- **On YouTube**: Docks unobtrusively in YouTube's top header bar—**immediately to the left of the `+ Create` button**—showing your watched percentage (e.g., `24.3%`) and a compact red progress bar, with full drag-and-drop support.
- **On Instagram Reels**: Displays a **minimalist progress pod** with a whole-number percentage (e.g., `10%`, no decimals) and progress bar positioned **right next to the active reel**, isolated inside a closed Shadow DOM, with drag-and-drop and double-click reset.

---

## Key Highlights

- **One Extension, Two Platforms**: Dedicated content scripts in `manifest.json` load `youtube.js` + `youtube.css` on YouTube and `instagram.js` on Instagram—zero cross-site overhead.
- **YouTube Header Docking & Live Support**: Works across `/watch`, `/shorts`, `/live`, and `/embed`, displaying `0.0%`–`100.0%` (or `LIVE` on live streams) without covering the player.
- **Instagram Reel Pod Next to Reel**: Automatically anchors `16px` to the right of the active reel video (`Math.max(16, rect.top + 6)`) on `/reel/...` and `/reels/...` routes, displaying whole-number percentages (`0%`–`100%`) and a smooth progress bar.
- **Drag-and-Drop Anywhere + Double-Click Reset**: Drag either indicator anywhere on screen to save a custom position; double-click at any time to snap back to the default spot.
- **100% Client-Side & Private**: No background service workers, no external network requests, and zero telemetry.

---

## Visual Design & UI Layout

| Platform / Mode | Location & Styling | Display & Behavior |
| :--- | :--- | :--- |
| **YouTube — Docked (Default)** | Inserted in `ytd-masthead #end #buttons` before `+ Create`. Height: `36px`, `min-width: 66px`, pill radius `18px`. | Shows pure percentage (`#FF0000`, `13px` bold) above a `3px` red progress bar. |
| **YouTube — Floating (Dragged)** | `position: fixed; z-index: 999999;` with frosted glass dark backdrop (`backdrop-filter: blur(8px)`). | Moves anywhere within the viewport; double-click re-docks to the masthead. |
| **Instagram Reels — Default** | Closed Shadow DOM (`#rpi-extension-host`) anchored `16px` right of the active reel, near its top edge, clamped with an `8px` viewport margin. | Dark translucent capsule (`min-width: 78px`, `padding: 8px 15px 9px`, `backdrop-filter: blur(10px)`) showing whole-number percentage (`#ef4438`, `13px`) above a `56px × 4px` progress bar. |
| **Instagram Reels — Dragged** | Repositioned via pointer drag with `cursor: grabbing` feedback and viewport clamping. | Saves coordinates to `chrome.storage.local`; double-click snaps back next to the reel. |

---

## How It Works (Deep Dive)

### 1. YouTube (`youtube.js` + `youtube.css`)
- **Header Insertion & SPA Navigation**: Listens to `yt-navigate-start`, `yt-navigate-finish`, `yt-page-data-updated`, `popstate`, and a `MutationObserver` to locate `ytd-masthead #end` and dock left of `+ Create`.
- **Memoized Progress Updates**: Native `<video>` events (`timeupdate`, `seeking`, `play`, `pause`, `ended`, etc.) calculate `(currentTime / duration) * 100` and skip DOM writes if the formatted `0.1%` string has not changed. Detects live streams via `duration === Infinity` or `.ytp-live-badge`.
- **Persistence**: Coordinates dragged beyond a `3px` pointer threshold are saved in `localStorage` under `yt-progress-indicator-pos`.

### 2. Instagram Reels (`instagram.js`)
- **Active Reel Selection**: Because Instagram preloads multiple `<video>` elements in the Reels feed, `findActiveReelVideo()` scores rendered videos (`>= 40×40px`) by visible viewport area, proximity to the viewport center, and active playback (`!paused && !ended`) to bind to the reel you are watching.
- **Next-to-Reel Anchoring**: `getDefaultReelPosition()` reads the active `<video>` bounding rect and places the pod at `left = rect.right + 16`, `top = Math.max(16, rect.top + 6)`, keeping it aligned during scroll, resize, and layout shifts unless a custom dragged position is set.
- **Smooth `rAF` Loop**: Uses `requestAnimationFrame` while playing for fluid bar movement and pauses the loop automatically when paused, ended, or when the tab is hidden (`visibilitychange`).
- **Persistence**: Coordinates dragged beyond a `2px` threshold are saved in `chrome.storage.local` under `rpi_position` (with a `localStorage` fallback).

---

## Architecture Diagram

```mermaid
flowchart TD
    A["Browser Tab Load (Manifest V3)"] --> B{"Host Match?"}

    B -- "youtube.com / m.youtube.com" --> YT1["Inject youtube.js + youtube.css"]
    YT1 --> YT2["Check localStorage ('yt-progress-indicator-pos')"]
    YT2 -- "Saved Coords" --> YT3["Floating Pill at (x, y)"]
    YT2 -- "Default" --> YT4["Dock in Masthead Left of '+ Create'"]
    YT3 & YT4 --> YT5["HTML5 Video Events -> Render % + Bar (or LIVE)"]

    B -- "instagram.com" --> IG1["Inject instagram.js (Closed Shadow DOM)"]
    IG1 --> IG2{"Route matches /reel or /reels?"}
    IG2 -- No --> IG3["Hide Pod & Unbind Video"]
    IG2 -- Yes --> IG4["Score Visible <video> Elements -> Bind Active Reel"]
    IG4 --> IG5["Check chrome.storage.local ('rpi_position')"]
    IG5 -- "Saved Coords" --> IG6["Render Whole-% + Bar Pod at Saved (left, top)"]
    IG5 -- "Default" --> IG7["Anchor Pod 16px Right of Reel Video"]
    IG6 & IG7 --> IG8["rAF Loop + Media Events -> Update Whole-% & Bar"]
```

---

## Step-by-Step Installation & Usage Guide

### 1. Load into Brave (or Chromium)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/RaunakSachdeva2004/youtube-progress-indicator.git
   ```
2. Open `brave://extensions/` (or `chrome://extensions/`) in your browser.
3. Toggle **Developer mode** in the top-right corner to **ON**.
4. Click **Load unpacked** and select the folder:
   `c:\CODE PLAYGROUND\PROJECTS\brave extensions\youtube-progress-indicator`
5. If you previously used a separate Instagram Reel Progress extension, remove it to prevent duplicate overlays, then click **Reload** on this extension.

### 2. Using the Extension
- **On YouTube**:
  1. Open any video, Short, or stream on [youtube.com](https://www.youtube.com).
  2. View the red percentage and progress bar to the left of `+ Create` in the top-right header.
  3. Drag anywhere to reposition; **double-click** to snap back to the header.
- **On Instagram**:
  1. Open any Reel on [instagram.com/reels](https://www.instagram.com/reels/).
  2. View the compact progress pod (whole-number `%` + bar) just to the right of the reel.
  3. Drag anywhere to reposition; **double-click** to snap back next to the reel.

---

## File & Project Structure

```text
youtube-progress-indicator/
├── icons/                  # Extension icons (16x16, 32x32, 48x48, 128x128, 512x512)
├── manifest.json           # Manifest V3 config with YouTube and Instagram content scripts
├── youtube.js              # YouTube header docking, drag-and-drop, and playback tracking
├── youtube.css             # YouTube header pill, floating glassmorphism, and dragging styles
├── instagram.js            # Instagram Reels detection, Shadow DOM pod, and rAF tracking
├── scripts/
│   └── generate_icons.py   # Icon asset generator
└── readme.md               # Documentation, architecture diagram, and setup guide
```

---

## Performance & Privacy

- **Minimal Footprint**: Platform scripts load only on their matching domains; redundant DOM writes are skipped on both YouTube and Instagram, and Instagram's `rAF` loop halts whenever playback pauses or the tab is hidden.
- **Permissions**: Requests only `storage` (`chrome.storage.local`) to persist your custom Instagram pod coordinates across sessions.
- **Privacy**: 100% client-side execution with zero external requests or tracking.
