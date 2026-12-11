(() => {
  if (window.__ytMiniPlayerInitialized) return;
  window.__ytMiniPlayerInitialized = true;

  const CARD_ID = 'yt-miniplayer-ext-card';
  const STYLE_ID = 'yt-miniplayer-ext-style';
  const PLACEHOLDER_ID = 'yt-miniplayer-ext-placeholder';

  let state = {
    active: false,
    playerEl: null,
    placeholderEl: null,
    originalParent: null,
    cleanupListeners: null
  };

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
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
      #${CARD_ID} .ytmp-btn.active {
        background: rgba(255, 0, 51, 0.2);
        border-color: #ff0033;
        color: #fff;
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
      #${CARD_ID}.ytmp-minimized .ytmp-footer {
        display: none !important;
      }
      #${CARD_ID} .ytmp-footer {
        height: 12px;
        background: #16161d;
        border-top: 1px solid #262630;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-shrink: 0;
        position: relative;
      }
      #${CARD_ID} .ytmp-resize-handle {
        width: 24px;
        height: 100%;
        cursor: nwse-resize;
        background: linear-gradient(135deg, transparent 50%, rgba(255, 255, 255, 0.4) 50%);
      }
      #${CARD_ID} .ytmp-resize-handle:hover {
        background: linear-gradient(135deg, transparent 50%, #ff0033 50%);
      }
      /* Adapt live YouTube player cleanly inside floating slot */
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
      #${CARD_ID} .ytmp-slot .ytp-chrome-bottom {
        width: calc(100% - 24px) !important;
        left: 12px !important;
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
    document.head.appendChild(style);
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

  function createOrFocusMiniPlayer({ title = null, width = 380, height = 214 } = {}) {
    injectStyles();

    // If already floating, un-minimize and update title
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
    const startH = Math.max(146, Math.min(height, window.innerHeight - 80));
    const startLeft = Math.max(16, window.innerWidth - startW - 24);
    const startTop = Math.max(16, window.innerHeight - startH - 68);

    const card = document.createElement('div');
    card.id = CARD_ID;
    card.style.left = `${startLeft}px`;
    card.style.top = `${startTop}px`;
    card.style.width = `${startW}px`;

    const cleanTitle = getCleanTitle(title);

    card.innerHTML = `
      <div class="ytmp-header" id="ytmpDragHandle">
        <div class="ytmp-brand">
          <span class="ytmp-dot"></span>
          <span class="ytmp-title"></span>
        </div>
        <div class="ytmp-controls">
          <input class="ytmp-opacity" type="range" min="40" max="100" value="100" title="Opacidad" />
          <button class="ytmp-btn ytmp-btn-ratio active" type="button" title="Bloquear proporción 16:9">16:9</button>
          <button class="ytmp-btn ytmp-btn-min" type="button" title="Reducir / Expandir">—</button>
          <button class="ytmp-btn ytmp-btn-close" type="button" title="Cerrar y devolver video">✕</button>
        </div>
      </div>
      <div class="ytmp-slot"></div>
      <div class="ytmp-footer">
        <div class="ytmp-resize-handle" title="Arrastra para redimensionar"></div>
      </div>
    `;

    const dragHandle = card.querySelector('.ytmp-header');
    const titleEl = card.querySelector('.ytmp-title');
    const opacitySlider = card.querySelector('.ytmp-opacity');
    const ratioBtn = card.querySelector('.ytmp-btn-ratio');
    const minBtn = card.querySelector('.ytmp-btn-min');
    const closeBtn = card.querySelector('.ytmp-btn-close');
    const slot = card.querySelector('.ytmp-slot');
    const resizeHandle = card.querySelector('.ytmp-resize-handle');

    titleEl.textContent = cleanTitle;
    titleEl.title = cleanTitle;
    slot.style.height = `${startH}px`;

    // Move live YouTube player seamlessly into the floating card (keeps exact playback position)
    slot.appendChild(playerEl);
    document.documentElement.appendChild(card);

    let lockRatio = true;

    ratioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lockRatio = !lockRatio;
      ratioBtn.classList.toggle('active', lockRatio);
      if (lockRatio) {
        const w = card.offsetWidth;
        slot.style.height = `${Math.round((w * 9) / 16)}px`;
        triggerYouTubeResize();
      }
    });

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
        const nextW = Math.min(maxW, Math.max(260, resizeStartW + deltaX));
        const nextH = lockRatio
          ? Math.round((nextW * 9) / 16)
          : Math.max(146, Math.min(window.innerHeight - card.offsetTop - 52, resizeStartH + deltaY));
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
