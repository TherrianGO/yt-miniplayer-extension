(() => {
  if (window.__ytMiniPlayerInitialized) return;
  window.__ytMiniPlayerInitialized = true;

  const CARD_ID = 'yt-miniplayer-ext-card';
  const STYLE_ID = 'yt-miniplayer-ext-style';
  const PLACEHOLDER_ID = 'yt-miniplayer-ext-placeholder';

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

  let state = {
    active: false,
    playerEl: null,
    placeholderEl: null,
    originalParent: null,
    cleanupListeners: null
  };

  function formatTime(totalSeconds) {
    if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
    const secs = Math.floor(totalSeconds);
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = `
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
      #${CARD_ID} * {
        box-sizing: border-box;
      }
      #${CARD_ID} .ytmp-header {
        height: 32px;
        background: #1a1a21;
        border-bottom: 1px solid #2a2a34;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 8px;
        cursor: grab;
        gap: 6px;
        flex-shrink: 0;
      }
      #${CARD_ID} .ytmp-header:active {
        cursor: grabbing;
      }
      #${CARD_ID} .ytmp-brand {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      #${CARD_ID} .ytmp-dot {
        width: 8px;
        height: 8px;
        border-radius: 3px;
        background: #ff0033;
        flex-shrink: 0;
      }
      #${CARD_ID} .ytmp-title {
        font-size: 11px;
        font-weight: 600;
        color: #d7d7e0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${CARD_ID} .ytmp-controls {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      #${CARD_ID} .ytmp-btn {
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
      #${CARD_ID} .ytmp-btn:hover {
        background: #343442;
      }
      #${CARD_ID} .ytmp-btn-close:hover {
        background: #d90429;
        border-color: #d90429;
        color: #fff;
      }
      #${CARD_ID} .ytmp-opacity {
        width: 48px;
        accent-color: #ff0033;
        cursor: pointer;
      }
      #${CARD_ID} .ytmp-slot {
        position: relative;
        width: 100%;
        background: #000;
        overflow: hidden;
      }
      #${CARD_ID}.ytmp-minimized .ytmp-slot,
      #${CARD_ID}.ytmp-minimized .ytmp-bar {
        display: none !important;
      }
      /* Custom bottom control bar (replaces YouTube's cluttered native chrome) */
      #${CARD_ID} .ytmp-bar {
        background: #16161d;
        border-top: 1px solid #262630;
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
      }
      #${CARD_ID} .ytmp-seek-wrap {
        width: 100%;
        height: 12px;
        display: flex;
        align-items: center;
        padding: 0 8px;
        cursor: pointer;
      }
      #${CARD_ID} .ytmp-seek {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: #353543;
        outline: none;
        cursor: pointer;
      }
      #${CARD_ID} .ytmp-seek::-webkit-slider-thumb {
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
      #${CARD_ID} .ytmp-bar-row {
        height: 34px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 0 2px 6px;
        gap: 6px;
      }
      #${CARD_ID} .ytmp-bar-left {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      #${CARD_ID} .ytmp-icon-btn {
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
      #${CARD_ID} .ytmp-icon-btn:hover {
        background: #282834;
      }
      #${CARD_ID} .ytmp-icon-btn svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
        display: block;
      }
      #${CARD_ID} .ytmp-vol-group {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      #${CARD_ID} .ytmp-vol-slider {
        -webkit-appearance: none;
        appearance: none;
        width: 56px;
        height: 4px;
        border-radius: 999px;
        background: #353543;
        outline: none;
        cursor: pointer;
      }
      #${CARD_ID} .ytmp-vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #f3f3f6;
        cursor: pointer;
      }
      #${CARD_ID} .ytmp-time {
        font-size: 11px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: #c2c2d0;
        white-space: nowrap;
        margin-left: 2px;
      }
      #${CARD_ID} .ytmp-resize-handle {
        width: 20px;
        height: 20px;
        align-self: flex-end;
        cursor: nwse-resize;
        flex-shrink: 0;
        background: linear-gradient(135deg, transparent 52%, rgba(255, 255, 255, 0.38) 52%);
        border-bottom-right-radius: 10px;
      }
      #${CARD_ID} .ytmp-resize-handle:hover {
        background: linear-gradient(135deg, transparent 52%, #ff0033 52%);
      }
      /* Adapt live YouTube video cleanly & hide ALL native YouTube control overlays */
      #${CARD_ID} .ytmp-slot #movie_player,
      #${CARD_ID} .ytmp-slot #shorts-player {
        width: 100% !important;
        height: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        position: relative !important;
      }
      #${CARD_ID} .ytmp-slot .html5-video-container {
        width: 100% !important;
        height: 100% !important;
      }
      #${CARD_ID} .ytmp-slot video.html5-main-video {
        width: 100% !important;
        height: 100% !important;
        left: 0 !important;
        top: 0 !important;
        object-fit: contain !important;
      }
      #${CARD_ID} .ytmp-slot .ytp-chrome-bottom,
      #${CARD_ID} .ytmp-slot .ytp-chrome-top,
      #${CARD_ID} .ytmp-slot .ytp-gradient-bottom,
      #${CARD_ID} .ytmp-slot .ytp-gradient-top,
      #${CARD_ID} .ytmp-slot .ytp-ce-element,
      #${CARD_ID} .ytmp-slot .ytp-watermark,
      #${CARD_ID} .ytmp-slot .ytp-paid-content-overlay,
      #${CARD_ID} .ytmp-slot .ytp-cards-button,
      #${CARD_ID} .ytmp-slot .ytp-suggested-action {
        display: none !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      #${PLACEHOLDER_ID} {
        width: 100%;
        height: 100%;
        min-height: 220px;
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

  function findLiveYouTubePlayer() {
    const watchPlayer = document.getElementById('movie_player');
    if (watchPlayer && watchPlayer.querySelector('video')) {
      return watchPlayer;
    }
    const shortsPlayer = document.getElementById('shorts-player');
    if (shortsPlayer && shortsPlayer.querySelector('video')) {
      return shortsPlayer;
    }
    return watchPlayer || shortsPlayer || null;
  }

  function triggerYouTubeResize() {
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  function restorePlayer() {
    if (state.cleanupListeners) {
      state.cleanupListeners();
      state.cleanupListeners = null;
    }

    const { playerEl, placeholderEl, originalParent } = state;
    if (playerEl) {
      if (placeholderEl && placeholderEl.isConnected) {
        placeholderEl.replaceWith(playerEl);
      } else if (originalParent && originalParent.isConnected) {
        originalParent.appendChild(playerEl);
      } else {
        const fallback =
          document.querySelector('#player-container-inner') ||
          document.querySelector('#ytd-player #container');
        if (fallback) {
          fallback.appendChild(playerEl);
        }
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
      playerEl: null,
      placeholderEl: null,
      originalParent: null,
      cleanupListeners: null
    };

    triggerYouTubeResize();
  }

  function getCleanTitle(fallbackTitle) {
    if (fallbackTitle) return fallbackTitle;
    return (
      (document.title || '')
        .replace(/^\(\d+\)\s*/, '')
        .replace(/\s*-\s*YouTube$/i, '')
        .trim() || 'YT MiniPlayer'
    );
  }

  function setSliderFill(input, percent, fillColor = '#ff0033') {
    const pct = Math.max(0, Math.min(100, percent));
    input.style.background = `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${pct}%, #353543 ${pct}%, #353543 100%)`;
  }

  function createOrFocusMiniPlayer({ title = null, width = 380, height = 214 } = {}) {
    injectStyles();

    // If an old card exists from a previous extension reload, recover the player first
    const staleCard = document.getElementById(CARD_ID);
    if (staleCard && !state.active) {
      const recoveredPlayer = staleCard.querySelector('#movie_player, #shorts-player');
      const existingPlaceholder = document.getElementById(PLACEHOLDER_ID);
      if (recoveredPlayer) {
        if (existingPlaceholder && existingPlaceholder.isConnected) {
          existingPlaceholder.replaceWith(recoveredPlayer);
        } else {
          const fallback =
            document.querySelector('#player-container-inner') ||
            document.querySelector('#ytd-player #container');
          if (fallback) fallback.appendChild(recoveredPlayer);
        }
      }
      staleCard.remove();
    }

    // If already floating in this instance, un-minimize and update title
    const existingCard = document.getElementById(CARD_ID);
    if (state.active && existingCard && state.playerEl && existingCard.contains(state.playerEl)) {
      existingCard.classList.remove('ytmp-minimized');
      const minBtn = existingCard.querySelector('.ytmp-btn-min');
      if (minBtn) minBtn.textContent = '—';
      const titleEl = existingCard.querySelector('.ytmp-title');
      const cleanTitle = getCleanTitle(title);
      if (titleEl) {
        titleEl.textContent = cleanTitle;
        titleEl.title = cleanTitle;
      }
      triggerYouTubeResize();
      return { ok: true, mode: 'live-player' };
    }

    const playerEl = findLiveYouTubePlayer();
    if (!playerEl || !playerEl.parentNode) {
      return { ok: false, error: 'No se encontró el reproductor de YouTube en esta pestaña.' };
    }

    const originalParent = playerEl.parentNode;
    const placeholderEl = document.createElement('div');
    placeholderEl.id = PLACEHOLDER_ID;

    const placeholderMsg = document.createElement('span');
    placeholderMsg.textContent = 'Reproduciendo en YT MiniPlayer flotante';
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.textContent = 'Devolver video aquí';
    restoreBtn.addEventListener('click', restorePlayer);
    placeholderEl.appendChild(placeholderMsg);
    placeholderEl.appendChild(restoreBtn);

    originalParent.insertBefore(placeholderEl, playerEl);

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
      <div class="ytmp-header">
        <div class="ytmp-brand">
          <span class="ytmp-dot"></span>
          <span class="ytmp-title"></span>
        </div>
        <div class="ytmp-controls">
          <input class="ytmp-opacity" type="range" min="40" max="100" value="100" title="Opacidad" />
          <button class="ytmp-btn ytmp-btn-min" type="button" title="Reducir / Expandir">—</button>
          <button class="ytmp-btn ytmp-btn-close" type="button" title="Cerrar y devolver video">✕</button>
        </div>
      </div>
      <div class="ytmp-slot"></div>
      <div class="ytmp-bar">
        <div class="ytmp-seek-wrap">
          <input class="ytmp-seek" type="range" min="0" max="1000" value="0" aria-label="Progreso del video" />
        </div>
        <div class="ytmp-bar-row">
          <div class="ytmp-bar-left">
            <button class="ytmp-icon-btn ytmp-play-btn" type="button" title="Reproducir / Pausar"></button>
            <div class="ytmp-vol-group">
              <button class="ytmp-icon-btn ytmp-mute-btn" type="button" title="Silenciar / Activar sonido"></button>
              <input class="ytmp-vol-slider" type="range" min="0" max="100" value="100" aria-label="Volumen" />
            </div>
            <span class="ytmp-time">0:00 / 0:00</span>
          </div>
          <div class="ytmp-resize-handle" title="Arrastra para redimensionar"></div>
        </div>
      </div>
    `;

    const dragHandle = card.querySelector('.ytmp-header');
    const titleEl = card.querySelector('.ytmp-title');
    const opacitySlider = card.querySelector('.ytmp-opacity');
    const minBtn = card.querySelector('.ytmp-btn-min');
    const closeBtn = card.querySelector('.ytmp-btn-close');
    const slot = card.querySelector('.ytmp-slot');
    const seekSlider = card.querySelector('.ytmp-seek');
    const playBtn = card.querySelector('.ytmp-play-btn');
    const muteBtn = card.querySelector('.ytmp-mute-btn');
    const volSlider = card.querySelector('.ytmp-vol-slider');
    const timeLabel = card.querySelector('.ytmp-time');
    const resizeHandle = card.querySelector('.ytmp-resize-handle');

    titleEl.textContent = cleanTitle;
    titleEl.title = cleanTitle;
    slot.style.height = `${startH}px`;

    // Move live YouTube player seamlessly into the floating card
    slot.appendChild(playerEl);
    document.documentElement.appendChild(card);

    // Sync custom controls with live HTML5 <video>
    const getVideo = () =>
      playerEl.querySelector('video.html5-main-video') ||
      playerEl.querySelector('video');

    let isSeeking = false;
    let lastNonZeroVolume = 0.7;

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
        if (!isSeeking) {
          const ratio = Math.max(0, Math.min(1, cur / dur));
          seekSlider.value = String(Math.round(ratio * 1000));
          setSliderFill(seekSlider, ratio * 100, '#ff0033');
          timeLabel.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
        }
      } else {
        seekSlider.value = '1000';
        setSliderFill(seekSlider, 100, '#ff0033');
        timeLabel.textContent = formatTime(cur);
      }
    }

    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const video = getVideo();
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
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

    // Header controls
    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isMin = card.classList.toggle('ytmp-minimized');
      minBtn.textContent = isMin ? '□' : '—';
      if (!isMin) {
        triggerYouTubeResize();
      }
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      restorePlayer();
    });

    opacitySlider.addEventListener('input', () => {
      card.style.opacity = String(parseInt(opacitySlider.value, 10) / 100);
    });
    opacitySlider.addEventListener('mousedown', (e) => e.stopPropagation());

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
          triggerYouTubeResize();
        }
      }
    };

    const handleNavigateFinish = () => {
      const updatedTitle = getCleanTitle();
      titleEl.textContent = updatedTitle;
      titleEl.title = updatedTitle;
      syncPlayState();
      syncVolumeState();
      syncTimeState();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('yt-navigate-finish', handleNavigateFinish);

    state = {
      active: true,
      playerEl,
      placeholderEl,
      originalParent,
      cleanupListeners: () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('yt-navigate-finish', handleNavigateFinish);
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

    triggerYouTubeResize();
    return { ok: true, mode: 'live-player' };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'YT_MINIPLAYER_INJECT') {
      const result = createOrFocusMiniPlayer(message.payload || {});
      sendResponse(result);
    }
  });
})();
