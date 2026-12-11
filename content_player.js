(() => {
  if (window.__floatingMiniPlayerInitialized) return;
  window.__floatingMiniPlayerInitialized = true;

  const CARD_ID = 'fmp-ext-card';
  const STYLE_ID = 'fmp-ext-style';
  const PLACEHOLDER_ID = 'fmp-ext-placeholder';
  const LAUNCHER_ID = 'fmp-ext-launcher';
  const OPACITY_STORAGE_KEY = 'fmp_saved_opacity';

  // Platforms with strict DRM / external React subtitle overlays work best with native Video PiP
  const NATIVE_PIP_DOMAINS =
    /(^|\.)(netflix\.com|primevideo\.com|disneyplus\.com|max\.com|hbomax\.com|tv\.apple\.com|starplus\.com)$/i;

  const ICON_PLAY =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.1-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>';
  const ICON_PAUSE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4V5zm7 0h4v14h-4V5z"/></svg>';
  const ICON_VOL_HIGH =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
  const ICON_VOL_LOW =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>';
  const ICON_VOL_MUTE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';
  const ICON_PIP =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z"/></svg>';

  let lastPlayedVideo = null;

  let state = {
    active: false,
    mode: null, // 'in-tab' | 'doc-pip'
    targetEl: null, // Element moved into floating slot (#movie_player on YouTube, or <video> elsewhere)
    videoEl: null,
    isRawVideo: false,
    savedControlsAttr: null,
    savedStyleCss: null,
    placeholderEl: null,
    originalParent: null,
    pipWindow: null,
    cleanupListeners: null
  };

  function isYouTubeHost() {
    return /(^|\.)youtube\.com$/i.test(window.location.hostname);
  }

  function isNativePipPreferredHost() {
    return NATIVE_PIP_DOMAINS.test(window.location.hostname);
  }

  function getSavedOpacity() {
    try {
      const parsed = parseInt(window.localStorage.getItem(OPACITY_STORAGE_KEY), 10);
      if (Number.isFinite(parsed) && parsed >= 35 && parsed <= 100) {
        return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return 100;
  }

  function saveOpacity(value) {
    try {
      window.localStorage.setItem(OPACITY_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
  }

  function formatTime(totalSeconds) {
    if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
    const secs = Math.floor(totalSeconds);
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function setSliderFill(input, percent, fillColor = '#ff0033') {
    const pct = Math.max(0, Math.min(100, percent));
    input.style.background = `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${pct}%, #353543 ${pct}%, #353543 100%)`;
  }

  /**
   * Collects all <video> elements across the document and open Shadow DOMs.
   */
  function collectAllVideos(root = document, results = []) {
    if (!root || !root.querySelectorAll) return results;
    const videos = root.querySelectorAll('video');
    for (const v of videos) {
      results.push(v);
    }
    const allElements = root.querySelectorAll('*');
    for (const el of allElements) {
      if (el.shadowRoot) {
        collectAllVideos(el.shadowRoot, results);
      }
    }
    return results;
  }

  function isUsableVideo(video, minWidth = 140, minHeight = 80) {
    if (!video || !video.isConnected) return false;
    const hasMedia =
      video.readyState >= 1 ||
      Boolean(video.currentSrc || video.src || video.srcObject);
    if (!hasMedia) return false;
    const rect = video.getBoundingClientRect();
    if (rect.width < minWidth || rect.height < minHeight) return false;
    const computed = window.getComputedStyle(video);
    if (computed.display === 'none' || computed.visibility === 'hidden') return false;
    return true;
  }

  /**
   * Finds the most relevant <video> element on the current page.
   */
  function findBestVideo(minWidth = 140, minHeight = 80) {
    if (lastPlayedVideo && isUsableVideo(lastPlayedVideo, minWidth, minHeight) && !lastPlayedVideo.paused) {
      return lastPlayedVideo;
    }

    const candidates = collectAllVideos().filter((v) => isUsableVideo(v, minWidth, minHeight));
    if (candidates.length === 0) return null;

    let best = null;
    let bestScore = -1;

    for (const v of candidates) {
      const rect = v.getBoundingClientRect();
      let score = rect.width * rect.height;
      if (!v.paused && !v.ended) score += 10_000_000;
      if (!v.muted && v.volume > 0) score += 1_000_000;
      if (v === lastPlayedVideo) score += 500_000;
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }

    return best;
  }

  /**
   * Resolves the element to move into the floating slot.
   * On YouTube we move #movie_player / #shorts-player; on all other sites we move the <video> directly.
   */
  function resolveTargetAndVideo() {
    const videoEl = findBestVideo(100, 60);
    if (!videoEl) return null;

    if (isYouTubeHost()) {
      const ytWrapper = videoEl.closest('#movie_player, #shorts-player');
      if (ytWrapper && ytWrapper.parentNode) {
        return { targetEl: ytWrapper, videoEl, isRawVideo: false };
      }
    }

    if (!videoEl.parentNode) return null;
    return { targetEl: videoEl, videoEl, isRawVideo: true };
  }

  function getCleanTitle(fallbackTitle) {
    if (fallbackTitle) return fallbackTitle;
    return (
      (document.title || '')
        .replace(/^\(\d+\)\s*/, '')
        .replace(/\s*[-|•]\s*(YouTube|Twitch|Vimeo|Kick)$/i, '')
        .trim() || 'Floating MiniPlayer'
    );
  }

  function getSharedControlsCss(rootSelector) {
    return `
      ${rootSelector} * {
        box-sizing: border-box;
      }
      ${rootSelector} .fmp-bar {
        background: #16161d;
        border-top: 1px solid #262630;
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-seek-wrap {
        width: 100%;
        height: 12px;
        display: flex;
        align-items: center;
        padding: 0 8px;
        cursor: pointer;
      }
      ${rootSelector} .fmp-seek {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: #353543;
        outline: none;
        cursor: pointer;
      }
      ${rootSelector} .fmp-seek::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #ff0033;
        border: 2px solid #fff;
        cursor: pointer;
        box-shadow: 0 0 4px rgba(0, 0, 0, 0.5);
      }
      ${rootSelector} .fmp-bar-row {
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 6px 2px 6px;
        gap: 6px;
      }
      ${rootSelector} .fmp-bar-left {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      ${rootSelector} .fmp-icon-btn {
        width: 28px;
        height: 28px;
        border-radius: 7px;
        border: none;
        background: transparent;
        color: #f3f3f6;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
        transition: background 0.12s ease;
      }
      ${rootSelector} .fmp-icon-btn:hover {
        background: #282834;
      }
      ${rootSelector} .fmp-icon-btn svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
        display: block;
      }
      ${rootSelector} .fmp-vol-group {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-vol-slider {
        -webkit-appearance: none;
        appearance: none;
        width: 54px;
        height: 4px;
        border-radius: 999px;
        background: #353543;
        outline: none;
        cursor: pointer;
      }
      ${rootSelector} .fmp-vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #f3f3f6;
        cursor: pointer;
      }
      ${rootSelector} .fmp-time {
        font-size: 11px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: #c2c2d0;
        white-space: nowrap;
        margin-left: 2px;
      }
      ${rootSelector} .fmp-live-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.04em;
        color: #ff4d6d;
      }
      ${rootSelector} .fmp-live-badge::before {
        content: "";
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #ff0033;
      }
      ${rootSelector} .fmp-opacity {
        -webkit-appearance: none;
        appearance: none;
        width: 52px;
        height: 4px;
        border-radius: 999px;
        background: #353543;
        outline: none;
        cursor: pointer;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-opacity::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #ffffff;
        cursor: pointer;
        box-shadow: 0 0 3px rgba(0, 0, 0, 0.45);
      }
      ${rootSelector} .fmp-topbar {
        height: 28px;
        background: #1a1a21;
        border-bottom: 1px solid #2a2a34;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 8px;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-brand {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      ${rootSelector} .fmp-top-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-dot {
        width: 7px;
        height: 7px;
        border-radius: 2px;
        background: #ff0033;
        flex-shrink: 0;
      }
      ${rootSelector} .fmp-title {
        font-size: 11px;
        font-weight: 600;
        color: #d7d7e0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
        min-width: 0;
      }
      ${rootSelector} .fmp-slot #movie_player,
      ${rootSelector} .fmp-slot #shorts-player {
        width: 100% !important;
        height: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        position: relative !important;
        background: #000 !important;
      }
      ${rootSelector} .fmp-slot .html5-video-container {
        width: 100% !important;
        height: 100% !important;
      }
      ${rootSelector} .fmp-slot video {
        width: 100% !important;
        height: 100% !important;
        max-width: 100% !important;
        max-height: 100% !important;
        left: 0 !important;
        top: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        position: static !important;
        transform: none !important;
        object-fit: contain !important;
        display: block !important;
        background: #000 !important;
      }
      /* Hide native YouTube player bars only; leave ad & legal sponsorship disclosures intact */
      ${rootSelector} .fmp-slot .ytp-chrome-bottom,
      ${rootSelector} .fmp-slot .ytp-chrome-top,
      ${rootSelector} .fmp-slot .ytp-gradient-bottom,
      ${rootSelector} .fmp-slot .ytp-gradient-top,
      ${rootSelector} .fmp-slot .ytp-ce-element,
      ${rootSelector} .fmp-slot .ytp-watermark,
      ${rootSelector} .fmp-slot .ytp-cards-button,
      ${rootSelector} .fmp-slot .ytp-suggested-action {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
    `;
  }

  function injectPageStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = `
      #${LAUNCHER_ID} {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 2147483640;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background: rgba(18, 18, 22, 0.92);
        color: #f3f3f6;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 999px;
        padding: 8px 13px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        backdrop-filter: blur(8px);
        transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
      }
      #${LAUNCHER_ID}:hover {
        transform: translateY(-1px);
        background: #1d1d26;
        border-color: rgba(255, 0, 51, 0.65);
      }
      #${LAUNCHER_ID} svg {
        width: 15px;
        height: 15px;
        fill: #ff0033;
        flex-shrink: 0;
      }
      #${LAUNCHER_ID}.fmp-hidden {
        display: none !important;
      }
      #${CARD_ID} {
        position: fixed;
        z-index: 2147483647;
        background: #121216;
        border: 1px solid #2e2e38;
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 16px 44px rgba(0, 0, 0, 0.65);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #f3f3f6;
        user-select: none;
        display: flex;
        flex-direction: column;
        transition: opacity 0.12s ease;
      }
      #${CARD_ID} .fmp-header {
        cursor: grab;
      }
      #${CARD_ID} .fmp-header:active {
        cursor: grabbing;
      }
      #${CARD_ID} .fmp-btn-close {
        background: #262630;
        border: 1px solid #353543;
        color: #e4e4ec;
        border-radius: 5px;
        font-size: 10.5px;
        font-weight: 600;
        padding: 2px 6px;
        cursor: pointer;
        line-height: 1.3;
      }
      #${CARD_ID} .fmp-btn-close:hover {
        background: #d90429;
        border-color: #d90429;
        color: #fff;
      }
      #${CARD_ID} .fmp-slot {
        position: relative;
        width: 100%;
        background: #000;
        overflow: hidden;
      }
      #${CARD_ID} .fmp-bar-row {
        padding-right: 0;
      }
      #${CARD_ID} .fmp-resize-handle {
        width: 20px;
        height: 20px;
        align-self: flex-end;
        cursor: nwse-resize;
        flex-shrink: 0;
        background: linear-gradient(135deg, transparent 52%, rgba(255, 255, 255, 0.38) 52%);
        border-bottom-right-radius: 10px;
      }
      #${CARD_ID} .fmp-resize-handle:hover {
        background: linear-gradient(135deg, transparent 52%, #ff0033 52%);
      }
      ${getSharedControlsCss(`#${CARD_ID}`)}
      #${PLACEHOLDER_ID} {
        width: 100%;
        height: 100%;
        min-height: 180px;
        background: #121216;
        border: 1px dashed #353543;
        border-radius: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        color: #b8b8c7;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        padding: 16px;
        text-align: center;
      }
      #${PLACEHOLDER_ID} button {
        background: #ff0033;
        color: #fff;
        border: none;
        border-radius: 8px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      #${PLACEHOLDER_ID} button:hover {
        background: #e0002d;
      }
    `;
  }

  function injectPipWindowStyles(pipDoc) {
    const style = pipDoc.createElement('style');
    style.textContent = `
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0c0c10;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #f3f3f6;
        user-select: none;
      }
      .fmp-pip-shell {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        background: #121216;
        transition: opacity 0.12s ease;
      }
      .fmp-pip-shell .fmp-slot {
        flex: 1 1 auto;
        min-height: 0;
        width: 100%;
        background: #000;
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      ${getSharedControlsCss('.fmp-pip-shell')}
    `;
    pipDoc.head.appendChild(style);
  }

  function triggerResize() {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  function updateLauncherVisibility() {
    // Only show launcher in top-level window when a visible video exists and player is not active
    if (window.top !== window) return;

    const hasVideo = !state.active && Boolean(findBestVideo(200, 120));
    let launcher = document.getElementById(LAUNCHER_ID);

    if (!hasVideo) {
      if (launcher) launcher.classList.add('fmp-hidden');
      return;
    }

    injectPageStyles();
    if (!launcher) {
      launcher = document.createElement('button');
      launcher.id = LAUNCHER_ID;
      launcher.type = 'button';
      launcher.title = 'Abrir ventana flotante siempre encima (persiste al cambiar de pestaña)';
      launcher.innerHTML = `${ICON_PIP}<span>MiniPlayer flotante</span>`;
      launcher.addEventListener('click', () => {
        openFloatingPlayer({ title: getCleanTitle() });
      });
      document.documentElement.appendChild(launcher);
    }
    launcher.classList.remove('fmp-hidden');
  }

  function ensurePlaceholder(targetEl, messageText) {
    if (state.placeholderEl && state.placeholderEl.isConnected) {
      const msg = state.placeholderEl.querySelector('span');
      if (msg) msg.textContent = messageText;
      return state.placeholderEl;
    }

    const originalParent = targetEl.parentNode;
    const placeholderEl = document.createElement('div');
    placeholderEl.id = PLACEHOLDER_ID;

    const placeholderMsg = document.createElement('span');
    placeholderMsg.textContent = messageText;
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.textContent = 'Devolver video aquí';
    restoreBtn.addEventListener('click', restorePlayer);
    placeholderEl.appendChild(placeholderMsg);
    placeholderEl.appendChild(restoreBtn);

    originalParent.insertBefore(placeholderEl, targetEl);
    state.originalParent = originalParent;
    state.placeholderEl = placeholderEl;
    return placeholderEl;
  }

  function attachCustomControls(container, getVideo, opacityTarget, isRawVideo) {
    const seekSlider = container.querySelector('.fmp-seek');
    const playBtn = container.querySelector('.fmp-play-btn');
    const muteBtn = container.querySelector('.fmp-mute-btn');
    const volSlider = container.querySelector('.fmp-vol-slider');
    const timeLabel = container.querySelector('.fmp-time');
    const opacitySlider = container.querySelector('.fmp-opacity');
    const slot = container.querySelector('.fmp-slot');

    const initialOpacity = getSavedOpacity();
    if (opacitySlider && opacityTarget) {
      const applyOpacity = (val) => {
        opacityTarget.style.opacity = String(val / 100);
        const pct = ((val - 35) / (100 - 35)) * 100;
        setSliderFill(opacitySlider, pct, '#ffffff');
      };
      opacitySlider.value = String(initialOpacity);
      applyOpacity(initialOpacity);
      opacitySlider.addEventListener('input', (e) => {
        e.stopPropagation();
        const val = parseInt(opacitySlider.value, 10) || 100;
        applyOpacity(val);
        saveOpacity(val);
      });
      opacitySlider.addEventListener('mousedown', (e) => e.stopPropagation());
    }

    let isSeeking = false;
    let lastNonZeroVolume = 0.7;

    function togglePlay() {
      const video = getVideo();
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    // For raw <video> elements (non-YouTube), clicking the video toggles play/pause
    const handleSlotClick = (e) => {
      if (!isRawVideo) return;
      if (e.target.closest('button') || e.target.closest('input')) return;
      togglePlay();
    };
    if (slot && isRawVideo) {
      slot.addEventListener('click', handleSlotClick);
    }

    function syncPlayState() {
      const video = getVideo();
      const paused = !video || video.paused;
      playBtn.innerHTML = paused ? ICON_PLAY : ICON_PAUSE;
      playBtn.title = paused ? 'Reproducir' : 'Pausar';
    }

    function syncVolumeState() {
      const video = getVideo();
      if (!video) return;
      const muted = video.muted || video.volume === 0;
      const volPct = muted ? 0 : Math.round(video.volume * 100);
      if (!muted && video.volume > 0) {
        lastNonZeroVolume = video.volume;
      }
      volSlider.value = String(volPct);
      setSliderFill(volSlider, volPct, '#f3f3f6');
      if (muted) {
        muteBtn.innerHTML = ICON_VOL_MUTE;
        muteBtn.title = 'Activar sonido';
      } else if (video.volume < 0.5) {
        muteBtn.innerHTML = ICON_VOL_LOW;
        muteBtn.title = 'Silenciar';
      } else {
        muteBtn.innerHTML = ICON_VOL_HIGH;
        muteBtn.title = 'Silenciar';
      }
    }

    function syncTimeState() {
      const video = getVideo();
      if (!video) return;
      const cur = video.currentTime || 0;
      const dur = video.duration;
      if (Number.isFinite(dur) && dur > 0) {
        seekSlider.disabled = false;
        if (!isSeeking) {
          const ratio = Math.max(0, Math.min(1, cur / dur));
          seekSlider.value = String(Math.round(ratio * 1000));
          setSliderFill(seekSlider, ratio * 100, '#ff0033');
          timeLabel.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
        }
      } else if (dur === Infinity) {
        seekSlider.disabled = true;
        seekSlider.value = '1000';
        setSliderFill(seekSlider, 100, '#ff0033');
        timeLabel.innerHTML = '<span class="fmp-live-badge">EN VIVO</span>';
      } else {
        seekSlider.value = '0';
        setSliderFill(seekSlider, 0, '#ff0033');
        timeLabel.textContent = formatTime(cur);
      }
    }

    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlay();
    });

    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const video = getVideo();
      if (!video) return;
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) {
          video.volume = lastNonZeroVolume || 0.7;
        }
      } else {
        video.muted = true;
      }
      syncVolumeState();
    });

    volSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const video = getVideo();
      if (!video) return;
      const val = parseInt(volSlider.value, 10) || 0;
      video.volume = val / 100;
      video.muted = val === 0;
      syncVolumeState();
    });

    seekSlider.addEventListener('mousedown', () => {
      isSeeking = true;
    });
    seekSlider.addEventListener('touchstart', () => {
      isSeeking = true;
    });

    seekSlider.addEventListener('input', () => {
      const video = getVideo();
      const pct = (parseInt(seekSlider.value, 10) || 0) / 10;
      setSliderFill(seekSlider, pct, '#ff0033');
      if (video && Number.isFinite(video.duration) && video.duration > 0) {
        const previewSec = (pct / 100) * video.duration;
        timeLabel.textContent = `${formatTime(previewSec)} / ${formatTime(video.duration)}`;
      }
    });

    const commitSeek = () => {
      const video = getVideo();
      if (video && Number.isFinite(video.duration) && video.duration > 0) {
        const ratio = (parseInt(seekSlider.value, 10) || 0) / 1000;
        video.currentTime = ratio * video.duration;
      }
      isSeeking = false;
      syncTimeState();
    };
    seekSlider.addEventListener('change', commitSeek);
    seekSlider.addEventListener('mouseup', commitSeek);
    seekSlider.addEventListener('touchend', commitSeek);

    const videoEl = getVideo();
    if (videoEl) {
      videoEl.addEventListener('play', syncPlayState);
      videoEl.addEventListener('pause', syncPlayState);
      videoEl.addEventListener('volumechange', syncVolumeState);
      videoEl.addEventListener('timeupdate', syncTimeState);
      videoEl.addEventListener('loadedmetadata', syncTimeState);
      videoEl.addEventListener('durationchange', syncTimeState);
    }

    syncPlayState();
    syncVolumeState();
    syncTimeState();

    return {
      syncAll: () => {
        syncPlayState();
        syncVolumeState();
        syncTimeState();
      },
      cleanup: () => {
        if (slot && isRawVideo) {
          slot.removeEventListener('click', handleSlotClick);
        }
        if (videoEl) {
          videoEl.removeEventListener('play', syncPlayState);
          videoEl.removeEventListener('pause', syncPlayState);
          videoEl.removeEventListener('volumechange', syncVolumeState);
          videoEl.removeEventListener('timeupdate', syncTimeState);
          videoEl.removeEventListener('loadedmetadata', syncTimeState);
          videoEl.removeEventListener('durationchange', syncTimeState);
        }
      }
    };
  }

  function restorePlayer() {
    if (state.cleanupListeners) {
      state.cleanupListeners();
      state.cleanupListeners = null;
    }

    const {
      targetEl,
      videoEl,
      isRawVideo,
      savedControlsAttr,
      savedStyleCss,
      placeholderEl,
      originalParent,
      pipWindow
    } = state;

    if (isRawVideo && videoEl) {
      if (savedControlsAttr !== null) {
        videoEl.setAttribute('controls', savedControlsAttr);
      }
      if (savedStyleCss !== null) {
        videoEl.style.cssText = savedStyleCss;
      }
    }

    if (targetEl) {
      if (placeholderEl && placeholderEl.isConnected) {
        placeholderEl.replaceWith(targetEl);
      } else if (originalParent && originalParent.isConnected) {
        originalParent.appendChild(targetEl);
      } else if (isYouTubeHost()) {
        const fallback =
          document.querySelector('#player-container-inner') ||
          document.querySelector('#ytd-player #container');
        if (fallback) fallback.appendChild(targetEl);
      }
    }

    if (placeholderEl && placeholderEl.isConnected) {
      placeholderEl.remove();
    }

    const existingCard = document.getElementById(CARD_ID);
    if (existingCard) {
      existingCard.remove();
    }

    state = {
      active: false,
      mode: null,
      targetEl: null,
      videoEl: null,
      isRawVideo: false,
      savedControlsAttr: null,
      savedStyleCss: null,
      placeholderEl: null,
      originalParent: null,
      pipWindow: null,
      cleanupListeners: null
    };

    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.close();
      } catch {
        // Ignore close errors
      }
    }

    triggerResize();
    updateLauncherVisibility();
  }

  function recoverStaleCard() {
    const staleCard = document.getElementById(CARD_ID);
    if (staleCard && !state.active) {
      const recovered =
        staleCard.querySelector('#movie_player, #shorts-player') ||
        staleCard.querySelector('video');
      const existingPlaceholder = document.getElementById(PLACEHOLDER_ID);
      if (recovered) {
        if (existingPlaceholder && existingPlaceholder.isConnected) {
          existingPlaceholder.replaceWith(recovered);
        } else if (isYouTubeHost()) {
          const fallback =
            document.querySelector('#player-container-inner') ||
            document.querySelector('#ytd-player #container');
          if (fallback) fallback.appendChild(recovered);
        }
      }
      staleCard.remove();
    }
  }

  async function tryNativeVideoPip(videoEl) {
    if (!videoEl || typeof videoEl.requestPictureInPicture !== 'function') {
      return null;
    }
    try {
      if (document.pictureInPictureElement === videoEl) {
        return { ok: true, mode: 'video-pip' };
      }
      await videoEl.requestPictureInPicture();
      return { ok: true, mode: 'video-pip' };
    } catch {
      return null;
    }
  }

  /**
   * Opens the active video in an always-on-top Document PiP window (or native Video PiP on DRM sites).
   */
  async function openFloatingPlayer({ title = null, width = 420, height = 290 } = {}) {
    injectPageStyles();
    recoverStaleCard();

    if (state.active && state.mode === 'doc-pip' && state.pipWindow && !state.pipWindow.closed) {
      state.pipWindow.focus();
      return { ok: true, mode: 'doc-pip' };
    }

    const resolved = state.active && state.targetEl
      ? { targetEl: state.targetEl, videoEl: state.videoEl, isRawVideo: state.isRawVideo }
      : resolveTargetAndVideo();

    if (!resolved) {
      return { ok: false, error: 'No se encontró ningún video activo en esta pestaña.' };
    }

    const { targetEl, videoEl, isRawVideo } = resolved;

    // On strict DRM streaming platforms, native Video PiP keeps DRM streams and subtitles intact
    if (isNativePipPreferredHost()) {
      const nativeRes = await tryNativeVideoPip(videoEl);
      if (nativeRes) return nativeRes;
    }

    if (!('documentPictureInPicture' in window)) {
      const nativeRes = await tryNativeVideoPip(videoEl);
      if (nativeRes) return nativeRes;
      return openInTabPlayer({ title, width: 380, height: 214 });
    }

    if (state.active && state.mode === 'in-tab') {
      if (state.cleanupListeners) {
        state.cleanupListeners();
        state.cleanupListeners = null;
      }
      const existingCard = document.getElementById(CARD_ID);
      if (existingCard) existingCard.remove();
    }

    let pipWindow;
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({
        width: Math.max(300, width),
        height: Math.max(210, height)
      });
    } catch {
      const nativeRes = await tryNativeVideoPip(videoEl);
      if (nativeRes) return nativeRes;
      return openInTabPlayer({ title, width: 380, height: 214 });
    }

    ensurePlaceholder(targetEl, 'Reproduciendo en Floating MiniPlayer (siempre encima entre pestañas)');
    injectPipWindowStyles(pipWindow.document);

    if (isRawVideo && state.savedStyleCss === null) {
      state.savedControlsAttr = videoEl.hasAttribute('controls')
        ? videoEl.getAttribute('controls') || ''
        : null;
      state.savedStyleCss = videoEl.style.cssText;
      videoEl.removeAttribute('controls');
    }

    const cleanTitle = getCleanTitle(title);
    pipWindow.document.title = cleanTitle;

    const shell = pipWindow.document.createElement('div');
    shell.className = 'fmp-pip-shell';
    shell.innerHTML = `
      <div class="fmp-topbar">
        <div class="fmp-brand">
          <span class="fmp-dot"></span>
          <span class="fmp-title"></span>
        </div>
        <div class="fmp-top-controls">
          <input class="fmp-opacity" type="range" min="35" max="100" value="100" title="Transparencia" aria-label="Transparencia" />
        </div>
      </div>
      <div class="fmp-slot"></div>
      <div class="fmp-bar">
        <div class="fmp-seek-wrap">
          <input class="fmp-seek" type="range" min="0" max="1000" value="0" aria-label="Progreso del video" />
        </div>
        <div class="fmp-bar-row">
          <div class="fmp-bar-left">
            <button class="fmp-icon-btn fmp-play-btn" type="button" title="Reproducir / Pausar"></button>
            <div class="fmp-vol-group">
              <button class="fmp-icon-btn fmp-mute-btn" type="button" title="Silenciar / Activar sonido"></button>
              <input class="fmp-vol-slider" type="range" min="0" max="100" value="100" aria-label="Volumen" />
            </div>
            <span class="fmp-time">0:00 / 0:00</span>
          </div>
        </div>
      </div>
    `;

    const titleEl = shell.querySelector('.fmp-title');
    const slot = shell.querySelector('.fmp-slot');

    titleEl.textContent = cleanTitle;
    titleEl.title = cleanTitle;

    slot.append(targetEl);
    pipWindow.document.body.append(shell);

    const getActiveVideo = () =>
      isRawVideo
        ? videoEl
        : targetEl.querySelector('video.html5-main-video') || targetEl.querySelector('video') || videoEl;

    const controls = attachCustomControls(shell, getActiveVideo, shell, isRawVideo);

    const handleKeyDown = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        const video = getActiveVideo();
        if (video) {
          if (video.paused) video.play().catch(() => {});
          else video.pause();
        }
      }
    };
    pipWindow.addEventListener('keydown', handleKeyDown);

    const handlePageHide = () => {
      if (state.active && state.pipWindow === pipWindow) {
        restorePlayer();
      }
    };
    pipWindow.addEventListener('pagehide', handlePageHide);

    const handleTitleUpdate = () => {
      const updatedTitle = getCleanTitle();
      titleEl.textContent = updatedTitle;
      titleEl.title = updatedTitle;
      if (!pipWindow.closed) {
        pipWindow.document.title = updatedTitle;
      }
      controls.syncAll();
    };
    window.addEventListener('yt-navigate-finish', handleTitleUpdate);

    state = {
      ...state,
      active: true,
      mode: 'doc-pip',
      targetEl,
      videoEl,
      isRawVideo,
      pipWindow,
      cleanupListeners: () => {
        controls.cleanup();
        window.removeEventListener('yt-navigate-finish', handleTitleUpdate);
        if (!pipWindow.closed) {
          pipWindow.removeEventListener('keydown', handleKeyDown);
          pipWindow.removeEventListener('pagehide', handlePageHide);
        }
      }
    };

    updateLauncherVisibility();
    return { ok: true, mode: 'doc-pip' };
  }

  function openInTabPlayer({ title = null, width = 380, height = 214 } = {}) {
    injectPageStyles();
    recoverStaleCard();

    if (state.active && state.mode === 'doc-pip' && state.pipWindow && !state.pipWindow.closed) {
      state.pipWindow.focus();
      return { ok: true, mode: 'doc-pip' };
    }

    const existingCard = document.getElementById(CARD_ID);
    if (state.active && existingCard && state.targetEl && existingCard.contains(state.targetEl)) {
      const titleEl = existingCard.querySelector('.fmp-title');
      const cleanTitle = getCleanTitle(title);
      if (titleEl) {
        titleEl.textContent = cleanTitle;
        titleEl.title = cleanTitle;
      }
      triggerResize();
      return { ok: true, mode: 'in-tab' };
    }

    const resolved = resolveTargetAndVideo();
    if (!resolved) {
      return { ok: false, error: 'No se encontró ningún video activo en esta pestaña.' };
    }

    const { targetEl, videoEl, isRawVideo } = resolved;

    ensurePlaceholder(targetEl, 'Reproduciendo en Floating MiniPlayer');

    if (isRawVideo) {
      state.savedControlsAttr = videoEl.hasAttribute('controls')
        ? videoEl.getAttribute('controls') || ''
        : null;
      state.savedStyleCss = videoEl.style.cssText;
      videoEl.removeAttribute('controls');
    }

    const startW = Math.max(260, Math.min(width, window.innerWidth - 32));
    const startH = Math.max(146, Math.min(height, window.innerHeight - 108));
    const startLeft = Math.max(16, window.innerWidth - startW - 24);
    const startTop = Math.max(16, window.innerHeight - startH - 96);

    const card = document.createElement('div');
    card.id = CARD_ID;
    card.style.left = `${startLeft}px`;
    card.style.top = `${startTop}px`;
    card.style.width = `${startW}px`;

    const cleanTitle = getCleanTitle(title);

    card.innerHTML = `
      <div class="fmp-topbar fmp-header">
        <div class="fmp-brand">
          <span class="fmp-dot"></span>
          <span class="fmp-title"></span>
        </div>
        <div class="fmp-top-controls">
          <input class="fmp-opacity" type="range" min="35" max="100" value="100" title="Transparencia" aria-label="Transparencia" />
          <button class="fmp-btn-close" type="button" title="Cerrar y devolver video">✕</button>
        </div>
      </div>
      <div class="fmp-slot"></div>
      <div class="fmp-bar">
        <div class="fmp-seek-wrap">
          <input class="fmp-seek" type="range" min="0" max="1000" value="0" aria-label="Progreso del video" />
        </div>
        <div class="fmp-bar-row">
          <div class="fmp-bar-left">
            <button class="fmp-icon-btn fmp-play-btn" type="button" title="Reproducir / Pausar"></button>
            <div class="fmp-vol-group">
              <button class="fmp-icon-btn fmp-mute-btn" type="button" title="Silenciar / Activar sonido"></button>
              <input class="fmp-vol-slider" type="range" min="0" max="100" value="100" aria-label="Volumen" />
            </div>
            <span class="fmp-time">0:00 / 0:00</span>
          </div>
          <div class="fmp-resize-handle" title="Arrastra para redimensionar"></div>
        </div>
      </div>
    `;

    const dragHandle = card.querySelector('.fmp-header');
    const closeBtn = card.querySelector('.fmp-btn-close');
    const titleEl = card.querySelector('.fmp-title');
    const slot = card.querySelector('.fmp-slot');
    const resizeHandle = card.querySelector('.fmp-resize-handle');

    titleEl.textContent = cleanTitle;
    titleEl.title = cleanTitle;
    slot.style.height = `${startH}px`;

    slot.appendChild(targetEl);
    document.documentElement.appendChild(card);

    const getActiveVideo = () =>
      isRawVideo
        ? videoEl
        : targetEl.querySelector('video.html5-main-video') || targetEl.querySelector('video') || videoEl;

    const controls = attachCustomControls(card, getActiveVideo, card, isRawVideo);

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      restorePlayer();
    });

    // Dragging
    let isDragging = false;
    let dragOffsetX = 0;
    let dragOffsetY = 0;

    dragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('input')) return;
      isDragging = true;
      const rect = card.getBoundingClientRect();
      dragOffsetX = e.clientX - rect.left;
      dragOffsetY = e.clientY - rect.top;
      slot.style.pointerEvents = 'none';
      e.preventDefault();
    });

    // Resizing
    let isResizing = false;
    let resizeStartX = 0;
    let resizeStartY = 0;
    let resizeStartW = 0;
    let resizeStartH = 0;

    resizeHandle.addEventListener('mousedown', (e) => {
      isResizing = true;
      resizeStartX = e.clientX;
      resizeStartY = e.clientY;
      resizeStartW = card.offsetWidth;
      resizeStartH = slot.offsetHeight;
      slot.style.pointerEvents = 'none';
      e.preventDefault();
      e.stopPropagation();
    });

    const handleMouseMove = (e) => {
      if (isDragging) {
        const maxLeft = Math.max(0, window.innerWidth - card.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - card.offsetHeight);
        const nextLeft = Math.min(maxLeft, Math.max(0, e.clientX - dragOffsetX));
        const nextTop = Math.min(maxTop, Math.max(0, e.clientY - dragOffsetY));
        card.style.left = `${nextLeft}px`;
        card.style.top = `${nextTop}px`;
      } else if (isResizing) {
        const deltaX = e.clientX - resizeStartX;
        const deltaY = e.clientY - resizeStartY;
        const maxW = Math.max(260, window.innerWidth - card.offsetLeft - 8);
        const maxH = Math.max(146, window.innerHeight - card.offsetTop - 88);
        const nextW = Math.min(maxW, Math.max(260, resizeStartW + deltaX));
        const nextH = Math.min(maxH, Math.max(146, resizeStartH + deltaY));
        card.style.width = `${nextW}px`;
        slot.style.height = `${nextH}px`;
      }
    };

    const handleMouseUp = () => {
      if (isDragging || isResizing) {
        const wasResizing = isResizing;
        isDragging = false;
        isResizing = false;
        slot.style.pointerEvents = 'auto';
        if (wasResizing) {
          triggerResize();
        }
      }
    };

    const handleTitleUpdate = () => {
      const updatedTitle = getCleanTitle();
      titleEl.textContent = updatedTitle;
      titleEl.title = updatedTitle;
      controls.syncAll();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('yt-navigate-finish', handleTitleUpdate);

    state = {
      ...state,
      active: true,
      mode: 'in-tab',
      targetEl,
      videoEl,
      isRawVideo,
      pipWindow: null,
      cleanupListeners: () => {
        controls.cleanup();
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('yt-navigate-finish', handleTitleUpdate);
      }
    };

    triggerResize();
    updateLauncherVisibility();
    return { ok: true, mode: 'in-tab' };
  }

  // Track video playback universally with minimal overhead
  let checkTimer = null;
  function scheduleLauncherCheck() {
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      updateLauncherVisibility();
    }, 350);
  }

  document.addEventListener(
    'play',
    (e) => {
      if (e.target && e.target.tagName === 'VIDEO') {
        lastPlayedVideo = e.target;
        updateLauncherVisibility();
      }
    },
    true
  );

  document.addEventListener(
    'loadedmetadata',
    (e) => {
      if (e.target && e.target.tagName === 'VIDEO') {
        scheduleLauncherCheck();
      }
    },
    true
  );

  window.addEventListener('yt-navigate-finish', scheduleLauncherCheck);
  window.addEventListener('popstate', scheduleLauncherCheck);

  if (window.top === window && document.body) {
    const domObserver = new MutationObserver(scheduleLauncherCheck);
    domObserver.observe(document.body, { childList: true, subtree: true });
    scheduleLauncherCheck();
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'FMP_LAUNCH') {
      openFloatingPlayer(message.payload || {})
        .then((result) => sendResponse(result))
        .catch(() => sendResponse(openInTabPlayer(message.payload || {})));
      return true;
    }
  });
})();
