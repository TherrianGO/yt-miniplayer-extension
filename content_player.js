(() => {
  if (window.__ytMiniPlayerInitialized) return;
  window.__ytMiniPlayerInitialized = true;

  const HOST_ID = 'yt-miniplayer-ext-host';

  function buildEmbedUrl(videoId, startSeconds = 0) {
    const params = new URLSearchParams({
      autoplay: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1'
    });
    if (startSeconds > 0) {
      params.set('start', String(startSeconds));
    }
    return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
  }

  function createOrUpdatePlayer({ videoId, startSeconds = 0, width = 380, height = 214 }) {
    let host = document.getElementById(HOST_ID);
    if (host) {
      host.remove();
    }

    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    const startW = Math.max(240, Math.min(width, window.innerWidth - 32));
    const startH = Math.max(135, Math.min(height, window.innerHeight - 64));
    const startLeft = Math.max(16, window.innerWidth - startW - 24);
    const startTop = Math.max(16, window.innerHeight - startH - 56);

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .card {
          position: fixed;
          left: ${startLeft}px;
          top: ${startTop}px;
          width: ${startW}px;
          background: #121216;
          border: 1px solid #2e2e38;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
          pointer-events: auto;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #f3f3f6;
          user-select: none;
          transition: opacity 0.12s ease;
        }
        .header {
          height: 32px;
          background: #1a1a21;
          border-bottom: 1px solid #2a2a34;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 8px;
          cursor: grab;
          gap: 6px;
        }
        .header:active { cursor: grabbing; }
        .brand {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 3px;
          background: #ff0033;
          flex-shrink: 0;
        }
        .title {
          font-size: 11px;
          font-weight: 600;
          color: #d7d7e0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .controls {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .btn {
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
        .btn:hover { background: #343442; }
        .btn.active {
          background: rgba(255, 0, 51, 0.2);
          border-color: #ff0033;
          color: #fff;
        }
        .btn-close:hover {
          background: #d90429;
          border-color: #d90429;
          color: #fff;
        }
        .opacity-range {
          width: 48px;
          accent-color: #ff0033;
          cursor: pointer;
        }
        .video-box {
          position: relative;
          width: 100%;
          height: ${startH}px;
          background: #000;
        }
        .card.minimized .video-box {
          height: 0 !important;
          overflow: hidden;
        }
        .card.minimized .resize-handle {
          display: none;
        }
        iframe {
          width: 100%;
          height: 100%;
          border: none;
          display: block;
        }
        .resize-handle {
          position: absolute;
          right: 0;
          bottom: 0;
          width: 18px;
          height: 18px;
          cursor: nwse-resize;
          background: linear-gradient(135deg, transparent 50%, rgba(255, 255, 255, 0.45) 50%);
          border-bottom-right-radius: 10px;
          z-index: 2;
        }
        .resize-handle:hover {
          background: linear-gradient(135deg, transparent 50%, #ff0033 50%);
        }
      </style>
      <div class="card" id="card">
        <div class="header" id="dragHandle">
          <div class="brand">
            <span class="dot"></span>
            <span class="title">YT MiniPlayer</span>
          </div>
          <div class="controls">
            <input id="opacitySlider" class="opacity-range" type="range" min="40" max="100" value="100" title="Opacidad" />
            <button id="ratioBtn" class="btn active" type="button" title="Bloquear proporción 16:9">16:9</button>
            <button id="minBtn" class="btn" type="button" title="Reducir / Expandir">—</button>
            <button id="closeBtn" class="btn btn-close" type="button" title="Cerrar">✕</button>
          </div>
        </div>
        <div class="video-box" id="videoBox">
          <iframe
            id="ytFrame"
            src="${buildEmbedUrl(videoId, startSeconds)}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
          ></iframe>
          <div class="resize-handle" id="resizeHandle" title="Arrastra para redimensionar"></div>
        </div>
      </div>
    `;

    const card = shadow.getElementById('card');
    const dragHandle = shadow.getElementById('dragHandle');
    const videoBox = shadow.getElementById('videoBox');
    const ytFrame = shadow.getElementById('ytFrame');
    const resizeHandle = shadow.getElementById('resizeHandle');
    const ratioBtn = shadow.getElementById('ratioBtn');
    const minBtn = shadow.getElementById('minBtn');
    const closeBtn = shadow.getElementById('closeBtn');
    const opacitySlider = shadow.getElementById('opacitySlider');

    let lockRatio = true;

    ratioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lockRatio = !lockRatio;
      ratioBtn.classList.toggle('active', lockRatio);
      if (lockRatio) {
        const w = card.offsetWidth;
        videoBox.style.height = `${Math.round((w * 9) / 16)}px`;
      }
    });

    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isMin = card.classList.toggle('minimized');
      minBtn.textContent = isMin ? '□' : '—';
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      host.remove();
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
      ytFrame.style.pointerEvents = 'none';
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
      resizeStartH = videoBox.offsetHeight;
      ytFrame.style.pointerEvents = 'none';
      e.preventDefault();
      e.stopPropagation();
    });

    window.addEventListener('mousemove', (e) => {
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
        const maxW = Math.max(240, window.innerWidth - card.offsetLeft - 8);
        const nextW = Math.min(maxW, Math.max(240, resizeStartW + deltaX));
        const nextH = lockRatio
          ? Math.round((nextW * 9) / 16)
          : Math.max(135, Math.min(window.innerHeight - card.offsetTop - 40, resizeStartH + deltaY));
        card.style.width = `${nextW}px`;
        videoBox.style.height = `${nextH}px`;
      }
    });

    window.addEventListener('mouseup', () => {
      if (isDragging || isResizing) {
        isDragging = false;
        isResizing = false;
        ytFrame.style.pointerEvents = 'auto';
      }
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'YT_MINIPLAYER_INJECT' && message.payload?.videoId) {
      createOrUpdatePlayer(message.payload);
      sendResponse({ ok: true });
    }
  });
})();
