const DEFAULT_BOUNDS = {
  width: 480,
  height: 312,
  left: null,
  top: null
};

const EMBED_REFERER_RULE_IDS = [101, 102];

/**
 * Sets a valid HTTPS Referer ONLY for YouTube embed iframes initiated by this
 * extension's own pages (player.html on chrome-extension://), where Chrome
 * omits the Referer header natively (triggering YouTube Error 153).
 * Regular webpages are intentionally left untouched so their real Referer works.
 */
async function ensureEmbedRefererRules() {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) return;
  const extensionOrigin = `https://${chrome.runtime.id}.chromiumapp.org/`;
  const rules = [
    {
      id: 101,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          {
            header: 'Referer',
            operation: 'set',
            value: extensionOrigin
          }
        ]
      },
      condition: {
        urlFilter: '||youtube.com/embed/',
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ['sub_frame']
      }
    },
    {
      id: 102,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          {
            header: 'Referer',
            operation: 'set',
            value: extensionOrigin
          }
        ]
      },
      condition: {
        urlFilter: '||youtube-nocookie.com/embed/',
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ['sub_frame']
      }
    }
  ];

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: EMBED_REFERER_RULE_IDS,
      addRules: rules
    });
  } catch (err) {
    console.warn('YT MiniPlayer: failed to update embed Referer rules', err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensureEmbedRefererRules();
});

chrome.runtime.onStartup.addListener(() => {
  ensureEmbedRefererRules();
});

ensureEmbedRefererRules();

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

async function openFloatingWindow({
  videoId,
  startSeconds = 0,
  title = null,
  si = null,
  list = null,
  useNoCookie = false,
  width,
  height
}) {
  const saved = await getSavedBounds();
  const targetWidth = Math.max(240, width || saved.width);
  const targetHeight = Math.max(160, height || saved.height);

  const playerUrl = new URL(chrome.runtime.getURL('player.html'));
  playerUrl.searchParams.set('v', videoId);
  if (startSeconds > 0) {
    playerUrl.searchParams.set('t', String(startSeconds));
  }
  if (title) {
    playerUrl.searchParams.set('title', title);
  }
  if (si) {
    playerUrl.searchParams.set('si', si);
  }
  if (list) {
    playerUrl.searchParams.set('list', list);
  }
  if (useNoCookie) {
    playerUrl.searchParams.set('nocookie', '1');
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
