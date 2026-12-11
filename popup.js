const openInPageBtn = document.getElementById('openInPageBtn');
const errorMsg = document.getElementById('errorMsg');
const detectedBanner = document.getElementById('detectedBanner');
const detectedTitle = document.getElementById('detectedTitle');
const detectedTime = document.getElementById('detectedTime');

const DEFAULT_WIDTH = 380;
const DEFAULT_HEIGHT = 214;

function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.classList.remove('hidden');
}

function clearError() {
  errorMsg.textContent = '';
  errorMsg.classList.add('hidden');
}

function formatTime(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

async function readYouTubePlaybackState(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const video =
        document.querySelector('video.html5-main-video') ||
        document.querySelector('video');
      let currentTime = 0;
      if (video && Number.isFinite(video.currentTime) && video.currentTime > 0) {
        currentTime = Math.floor(video.currentTime);
      }
      const cleanTitle = (document.title || '')
        .replace(/^\(\d+\)\s*/, '')
        .replace(/\s*-\s*YouTube$/i, '')
        .trim();
      return {
        url: window.location.href,
        currentTime,
        title: cleanTitle || null
      };
    }
  });
  return results?.[0]?.result || null;
}

async function openInCurrentTab() {
  clearError();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    showError('Abre un video de YouTube en esta pestaña para activar el mini-reproductor.');
    return;
  }

  let liveState = null;
  try {
    liveState = await readYouTubePlaybackState(tab.id);
  } catch {
    // Fallback to tab.url if script reading fails
  }

  const targetUrl = liveState?.url || tab.url;
  const parsed = parseYouTubeInput(targetUrl);
  if (!parsed) {
    showError('No se detectó un video de YouTube en la pestaña actual.');
    return;
  }

  const startSeconds =
    liveState && typeof liveState.currentTime === 'number' && liveState.currentTime > 0
      ? liveState.currentTime
      : parsed.startSeconds;

  const title =
    liveState?.title ||
    parsed.title ||
    (tab.title || '').replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/i, '').trim() ||
    null;

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content_player.js']
    });
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: 'YT_MINIPLAYER_INJECT',
      payload: {
        videoId: parsed.videoId,
        startSeconds,
        title,
        width: DEFAULT_WIDTH,
        height: DEFAULT_HEIGHT
      }
    });
    if (response && response.ok === false) {
      showError(response.error || 'No se pudo activar el mini-reproductor.');
      return;
    }
    window.close();
  } catch {
    showError('No se pudo inyectar el mini-reproductor en esta pestaña.');
  }
}

openInPageBtn.addEventListener('click', openInCurrentTab);

(async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url) {
      openInPageBtn.disabled = true;
      showError('Abre un video de YouTube en esta pestaña para usar el mini-reproductor.');
      return;
    }

    const parsed = parseYouTubeInput(tab.url);
    if (!parsed) {
      openInPageBtn.disabled = true;
      showError('Abre un video de YouTube en esta pestaña para usar el mini-reproductor.');
      return;
    }

    let currentTime = parsed.startSeconds || 0;
    let title = (tab.title || parsed.videoId)
      .replace(/^\(\d+\)\s*/, '')
      .replace(/\s*-\s*YouTube$/i, '')
      .trim();

    try {
      const state = await readYouTubePlaybackState(tab.id);
      if (state?.currentTime > 0) {
        currentTime = state.currentTime;
      }
      if (state?.title) {
        title = state.title;
      }
    } catch {
      // Ignore preview read errors
    }

    detectedTitle.textContent = title || parsed.videoId;
    detectedBanner.classList.remove('hidden');

    if (currentTime > 0) {
      detectedTime.textContent = formatTime(currentTime);
      detectedTime.classList.remove('hidden');
    }
  } catch {
    openInPageBtn.disabled = true;
    showError('No se pudo leer la pestaña actual.');
  }
})();
