const DEFAULT_BOUNDS = {
  width: 480,
  height: 312,
  left: null,
  top: null
};

let activePlayerWindowId = null;

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === activePlayerWindowId) {
    activePlayerWindowId = null;
  }
});

async function getSavedBounds() {
  const { playerBounds } = await chrome.storage.local.get('playerBounds');
  return { ...DEFAULT_BOUNDS, ...(playerBounds || {}) };
}

async function openFloatingWindow({ videoId, startSeconds = 0, width, height }) {
  const saved = await getSavedBounds();
  const targetWidth = Math.max(240, width || saved.width);
  const targetHeight = Math.max(160, height || saved.height);

  const playerUrl = new URL(chrome.runtime.getURL('player.html'));
  playerUrl.searchParams.set('v', videoId);
  if (startSeconds > 0) {
    playerUrl.searchParams.set('t', String(startSeconds));
  }

  // Reuse existing floating window if still open
  if (activePlayerWindowId !== null) {
    try {
      const existing = await chrome.windows.get(activePlayerWindowId, { populate: true });
      if (existing && existing.tabs && existing.tabs.length > 0) {
        await chrome.tabs.update(existing.tabs[0].id, { url: playerUrl.toString() });
        await chrome.windows.update(activePlayerWindowId, {
          focused: true,
          width: targetWidth,
          height: targetHeight
        });
        return { windowId: activePlayerWindowId, reused: true };
      }
    } catch {
      activePlayerWindowId = null;
    }
  }

  const createOptions = {
    url: playerUrl.toString(),
    type: 'popup',
    width: targetWidth,
    height: targetHeight,
    focused: true
  };

  if (typeof saved.left === 'number' && typeof saved.top === 'number') {
    createOptions.left = Math.max(0, saved.left);
    createOptions.top = Math.max(0, saved.top);
  }

  const win = await chrome.windows.create(createOptions);
  activePlayerWindowId = win.id;
  return { windowId: win.id, reused: false };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'OPEN_FLOATING_WINDOW') {
    openFloatingWindow(message.payload)
      .then((res) => sendResponse({ ok: true, ...res }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'SAVE_WINDOW_BOUNDS') {
    chrome.storage.local.set({ playerBounds: message.payload })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'RESIZE_CURRENT_WINDOW') {
    const winId = sender?.tab?.windowId || activePlayerWindowId;
    if (!winId) {
      sendResponse({ ok: false, error: 'No active window' });
      return false;
    }
    chrome.windows.update(winId, {
      width: message.payload.width,
      height: message.payload.height
    })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
