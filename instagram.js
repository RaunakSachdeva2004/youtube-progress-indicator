(() => {
  'use strict';

  const STORAGE_KEY = 'rpi_position';
  const VIEWPORT_MARGIN = 8;
  const REEL_GAP_X = 16;
  const DEFAULT_TOP = 16;
  const FALLBACK_PILL_WIDTH = 88;
  const FALLBACK_PILL_HEIGHT = 42;
  const REEL_ROUTE_RE = /^\/reels?(?:\/|$)/i;

  let hostEl = null;
  let shadowRoot = null;
  let pillEl = null;
  let percentEl = null;
  let barFillEl = null;

  let activeVideo = null;
  let rafId = null;
  let lastUrl = location.href;
  let lastRenderedText = '';
  let lastRenderedWidth = '';
  let lastAppliedLeft = null;
  let lastAppliedTop = null;
  let customPosition = null; // { left, top } or null for default next-to-reel placement

  // Drag state
  let isDragging = false;
  let hasDragged = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOrigLeft = 0;
  let dragOrigTop = 0;

  const STYLES = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      pointer-events: none;
    }

    .rpi-pill {
      position: fixed;
      top: ${DEFAULT_TOP}px;
      left: ${VIEWPORT_MARGIN}px;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-width: 78px;
      padding: 8px 15px 9px;
      border-radius: 999px;
      background: rgba(34, 34, 36, 0.88);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
      cursor: grab;
      pointer-events: auto;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
      box-sizing: border-box;
      transition: opacity 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }

    .rpi-pill.visible {
      display: inline-flex;
    }

    .rpi-pill:hover {
      border-color: rgba(255, 255, 255, 0.25);
    }

    .rpi-pill.dragging {
      cursor: grabbing;
      transition: none;
      border-color: rgba(255, 255, 255, 0.32);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    }

    .rpi-percent {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.15;
      letter-spacing: 0.01em;
      font-variant-numeric: tabular-nums;
      color: #ef4438;
      margin-bottom: 5px;
      white-space: nowrap;
    }

    .rpi-track {
      width: 56px;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      overflow: hidden;
    }

    .rpi-fill {
      width: 0%;
      height: 100%;
      border-radius: 999px;
      background: #ef4438;
      will-change: width;
    }
  `;

  function isReelsRoute() {
    return REEL_ROUTE_RE.test(location.pathname);
  }

  function loadSavedPosition() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        try {
          chrome.storage.local.get([STORAGE_KEY], (result) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            const pos = result && result[STORAGE_KEY];
            if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
              resolve(pos);
            } else {
              resolve(null);
            }
          });
          return;
        } catch {
          // Fall through to localStorage fallback
        }
      }

      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const pos = JSON.parse(raw);
          if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
            resolve(pos);
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }
      resolve(null);
    });
  }

  function savePosition(pos) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: pos });
        return;
      } catch {
        // Fall through to localStorage fallback
      }
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    } catch {
      // Ignore storage errors
    }
  }

  function clearSavedPosition() {
    customPosition = null;
    positionPill();

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.remove([STORAGE_KEY]);
        return;
      } catch {
        // Fall through
      }
    }

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  function clampPosition(left, top) {
    const rect = pillEl ? pillEl.getBoundingClientRect() : { width: FALLBACK_PILL_WIDTH, height: FALLBACK_PILL_HEIGHT };
    const width = rect.width || FALLBACK_PILL_WIDTH;
    const height = rect.height || FALLBACK_PILL_HEIGHT;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN);

    return {
      left: Math.round(Math.min(Math.max(VIEWPORT_MARGIN, left), maxLeft)),
      top: Math.round(Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop)),
    };
  }

  function getDefaultReelPosition() {
    if (activeVideo && document.contains(activeVideo)) {
      const rect = activeVideo.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          left: rect.right + REEL_GAP_X,
          top: Math.max(DEFAULT_TOP, rect.top + 6),
        };
      }
    }

    return {
      left: window.innerWidth - FALLBACK_PILL_WIDTH - REEL_GAP_X,
      top: DEFAULT_TOP,
    };
  }

  function setPillCoordinates(left, top) {
    if (!pillEl) return null;
    const clamped = clampPosition(left, top);
    if (clamped.left !== lastAppliedLeft) {
      pillEl.style.left = `${clamped.left}px`;
      lastAppliedLeft = clamped.left;
    }
    if (clamped.top !== lastAppliedTop) {
      pillEl.style.top = `${clamped.top}px`;
      lastAppliedTop = clamped.top;
    }
    return clamped;
  }

  function positionPill() {
    if (!pillEl) return;
    if (customPosition) {
      customPosition = setPillCoordinates(customPosition.left, customPosition.top);
    } else {
      const defaultPos = getDefaultReelPosition();
      setPillCoordinates(defaultPos.left, defaultPos.top);
    }
  }

  function ensureUI() {
    if (hostEl && document.documentElement.contains(hostEl)) {
      return;
    }

    hostEl = document.createElement('div');
    hostEl.id = 'rpi-extension-host';
    shadowRoot = hostEl.attachShadow({ mode: 'closed' });

    const styleEl = document.createElement('style');
    styleEl.textContent = STYLES;

    pillEl = document.createElement('div');
    pillEl.className = 'rpi-pill';
    pillEl.title = 'Drag to move · Double-click to reset';

    percentEl = document.createElement('div');
    percentEl.className = 'rpi-percent';
    percentEl.textContent = '0%';

    const trackEl = document.createElement('div');
    trackEl.className = 'rpi-track';

    barFillEl = document.createElement('div');
    barFillEl.className = 'rpi-fill';

    trackEl.appendChild(barFillEl);
    pillEl.appendChild(percentEl);
    pillEl.appendChild(trackEl);

    shadowRoot.appendChild(styleEl);
    shadowRoot.appendChild(pillEl);
    document.documentElement.appendChild(hostEl);

    attachDragListeners();
    lastAppliedLeft = null;
    lastAppliedTop = null;
    positionPill();
  }

  function attachDragListeners() {
    pillEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = pillEl.getBoundingClientRect();
      isDragging = true;
      hasDragged = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragOrigLeft = rect.left;
      dragOrigTop = rect.top;

      pillEl.classList.add('dragging');
      pillEl.setPointerCapture(e.pointerId);
    });

    pillEl.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!hasDragged && Math.hypot(dx, dy) > 2) {
        hasDragged = true;
      }
      if (!hasDragged) return;

      customPosition = setPillCoordinates(dragOrigLeft + dx, dragOrigTop + dy);
    });

    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      pillEl.classList.remove('dragging');
      if (pillEl.hasPointerCapture(e.pointerId)) {
        pillEl.releasePointerCapture(e.pointerId);
      }
      if (hasDragged && customPosition) {
        savePosition(customPosition);
      }
    };

    pillEl.addEventListener('pointerup', endDrag);
    pillEl.addEventListener('pointercancel', endDrag);

    pillEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearSavedPosition();
    });
  }

  function findActiveReelVideo() {
    const videos = document.querySelectorAll('video');
    if (!videos.length) return null;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vCenterX = vw / 2;
    const vCenterY = vh / 2;

    let bestVideo = null;
    let bestScore = -1;

    for (const video of videos) {
      const rect = video.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) continue;

      const visW = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
      const visH = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
      const visArea = visW * visH;
      if (visArea <= 0) continue;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dist = Math.hypot(cx - vCenterX, cy - vCenterY);

      // Prefer the video occupying the most viewport area, centered, and currently playing
      let score = visArea - dist * 10;
      if (!video.paused && !video.ended) {
        score += 50000;
      }

      if (score > bestScore) {
        bestScore = score;
        bestVideo = video;
      }
    }

    return bestVideo;
  }

  function computeProgress(video) {
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      return 0;
    }
    const raw = (video.currentTime / video.duration) * 100;
    return Math.min(100, Math.max(0, raw));
  }

  function renderProgress() {
    if (!pillEl || !percentEl || !barFillEl) return;

    const pct = computeProgress(activeVideo);
    const text = `${Math.round(pct)}%`;
    const width = `${pct.toFixed(2)}%`;

    if (text !== lastRenderedText) {
      percentEl.textContent = text;
      lastRenderedText = text;
    }
    if (width !== lastRenderedWidth) {
      barFillEl.style.width = width;
      lastRenderedWidth = width;
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function tick() {
    rafId = null;
    if (!activeVideo || !isReelsRoute() || document.hidden) {
      return;
    }
    if (!customPosition && !isDragging) {
      positionPill();
    }
    renderProgress();
    if (!activeVideo.paused && !activeVideo.ended) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startLoopIfPlaying() {
    if (rafId !== null) return;
    if (activeVideo && !activeVideo.paused && !activeVideo.ended && !document.hidden && isReelsRoute()) {
      rafId = requestAnimationFrame(tick);
    }
  }

  const onVideoPlay = () => {
    renderProgress();
    startLoopIfPlaying();
  };

  const onVideoUpdate = () => {
    renderProgress();
  };

  const onVideoPauseOrEnd = () => {
    stopLoop();
    renderProgress();
  };

  function bindVideo(video) {
    if (activeVideo === video) return;

    if (activeVideo) {
      activeVideo.removeEventListener('play', onVideoPlay);
      activeVideo.removeEventListener('playing', onVideoPlay);
      activeVideo.removeEventListener('timeupdate', onVideoUpdate);
      activeVideo.removeEventListener('seeked', onVideoUpdate);
      activeVideo.removeEventListener('loadedmetadata', onVideoUpdate);
      activeVideo.removeEventListener('durationchange', onVideoUpdate);
      activeVideo.removeEventListener('pause', onVideoPauseOrEnd);
      activeVideo.removeEventListener('ended', onVideoPauseOrEnd);
      stopLoop();
    }

    activeVideo = video;

    if (activeVideo) {
      activeVideo.addEventListener('play', onVideoPlay);
      activeVideo.addEventListener('playing', onVideoPlay);
      activeVideo.addEventListener('timeupdate', onVideoUpdate);
      activeVideo.addEventListener('seeked', onVideoUpdate);
      activeVideo.addEventListener('loadedmetadata', onVideoUpdate);
      activeVideo.addEventListener('durationchange', onVideoUpdate);
      activeVideo.addEventListener('pause', onVideoPauseOrEnd);
      activeVideo.addEventListener('ended', onVideoPauseOrEnd);
      renderProgress();
      startLoopIfPlaying();
    }
  }

  function setPillVisible(visible) {
    if (!pillEl) return;
    if (visible) {
      if (!pillEl.classList.contains('visible')) {
        pillEl.classList.add('visible');
      }
      if (!isDragging) {
        positionPill();
      }
    } else {
      pillEl.classList.remove('visible');
    }
  }

  function syncState() {
    ensureUI();

    if (!isReelsRoute()) {
      bindVideo(null);
      setPillVisible(false);
      return;
    }

    const candidate = findActiveReelVideo();
    if (!candidate) {
      bindVideo(null);
      setPillVisible(false);
      return;
    }

    bindVideo(candidate);
    setPillVisible(true);
    renderProgress();
  }

  let syncScheduled = false;
  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    requestAnimationFrame(() => {
      syncScheduled = false;
      syncState();
    });
  }

  async function init() {
    customPosition = await loadSavedPosition();
    ensureUI();
    syncState();

    // Watch DOM swaps as Instagram loads/scrolls reels
    const observer = new MutationObserver(() => {
      scheduleSync();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    window.addEventListener('popstate', scheduleSync);
    window.addEventListener('scroll', scheduleSync, { passive: true, capture: true });
    window.addEventListener('resize', () => {
      if (!isDragging) {
        positionPill();
      }
      scheduleSync();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopLoop();
      } else {
        scheduleSync();
        startLoopIfPlaying();
      }
    });

    // Lightweight URL/video check for SPA navigation in isolated world
    setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        scheduleSync();
      } else if (isReelsRoute()) {
        const current = findActiveReelVideo();
        if (current !== activeVideo) {
          scheduleSync();
        }
      }
    }, 400);
  }

  init();
})();
