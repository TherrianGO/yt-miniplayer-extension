const openInPageBtn = document.getElementById('openInPageBtn');
const hintMsg = document.getElementById('hintMsg');
const errorMsg = document.getElementById('errorMsg');
const detectedBanner = document.getElementById('detectedBanner');
const detectedHost = document.getElementById('detectedHost');
const detectedTitle = document.getElementById('detectedTitle');
const detectedTime = document.getElementById('detectedTime');

const DEFAULT_WIDTH = 420;
const DEFAULT_HEIGHT = 290;

let detectedVideoInfo = null;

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

function isRestrictedUrl(url) {
  if (!url) return true;
  return !/^https?:\/\//i.test(url);
}

function getHostnameLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Video detectado';
  }
}

async function scanBestVideoInTab(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => {
      function collectShadowVideos(root, out) {
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) {
            for (const v of el.shadowRoot.querySelectorAll('video')) out.push(v);
            collectShadowVideos(el.shadowRoot, out);
          }
        }
        return out;
      }

      const pickBest = (list) => {
        let best = null;
        let bestScore = -1;
        for (const v of list) {
          const hasMedia =
            v.readyState >= 1 || Boolean(v.currentSrc || v.src || v.srcObject);
          if (!hasMedia) continue;
          const rect = v.getBoundingClientRect();
          if (rect.width < 100 || rect.height < 60) continue;
          const style = window.getComputedStyle(v);
          if (style.display === 'none' || style.visibility === 'hidden') continue;

          let score = rect.width * rect.height;
          if (!v.paused && !v.ended) score += 10_000_000;
          if (!v.muted && v.volume > 0) score += 1_000_000;

          if (score > bestScore) {
            bestScore = score;
            best = v;
          }
        }
        return best ? { best, bestScore } : null;
      };

      const found =
        pickBest(document.querySelectorAll('video')) ||
        pickBest(collectShadowVideos(document, []));
      if (!found) return null;
      const { best, bestScore } = found;

      return {
        score: bestScore,
        currentTime: Number.isFinite(best.currentTime) ? Math.floor(best.currentTime) : 0,
        isLive: best.duration === Infinity,
        title: (document.title || '')
          .replace(/^\(\d+\)\s*/, '')
          .replace(/\s*[-|•]\s*(YouTube|Twitch|Vimeo|Kick)$/i, '')
          .trim() || null
      };
    }
  });

  let winner = null;
  for (const entry of results || []) {
    if (!entry?.result) continue;
    if (!winner || entry.result.score > winner.score) {
      winner = { ...entry.result, frameId: entry.frameId };
    }
  }
  return winner;
}

async function openFloatingPlayer() {
  clearError();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id || isRestrictedUrl(tab.url)) {
    showError('Abre una página web con un video para activar el mini-reproductor.');
    return;
  }

  let targetInfo = detectedVideoInfo;
  try {
    const fresh = await scanBestVideoInTab(tab.id);
    if (fresh) targetInfo = fresh;
  } catch {
    // Use previously scanned info if available
  }

  if (!targetInfo) {
    showError('No se detectó ningún video reproduciéndose o listo en esta pestaña.');
    return;
  }

  const frameId = typeof targetInfo.frameId === 'number' ? targetInfo.frameId : 0;
  const cleanTitle =
    targetInfo.title ||
    (tab.title || '').replace(/^\(\d+\)\s*/, '').trim() ||
    'Floating MiniPlayer';

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [frameId] },
      files: ['content_player.js']
    });
    const response = await chrome.tabs.sendMessage(
      tab.id,
      {
        type: 'FMP_LAUNCH',
        payload: {
          title: cleanTitle,
          width: DEFAULT_WIDTH,
          height: DEFAULT_HEIGHT
        }
      },
      { frameId }
    );
    if (response && response.ok === false) {
      showError(response.error || 'No se pudo activar el mini-reproductor.');
      return;
    }
    window.close();
  } catch {
    showError('Esta página no permite inyectar el mini-reproductor.');
  }
}

openInPageBtn.addEventListener('click', openFloatingPlayer);

(async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || isRestrictedUrl(tab.url)) {
      openInPageBtn.disabled = true;
      showError('Abre una página web con un video para usar el mini-reproductor.');
      return;
    }

    const best = await scanBestVideoInTab(tab.id);
    if (!best) {
      openInPageBtn.disabled = true;
      showError('No se encontró ningún video activo en esta pestaña. Reproduce un video y vuelve a abrir.');
      return;
    }

    detectedVideoInfo = best;
    detectedHost.textContent = `Video en ${getHostnameLabel(tab.url)}`;
    detectedTitle.textContent =
      best.title || (tab.title || '').replace(/^\(\d+\)\s*/, '').trim() || 'Video detectado';
    detectedBanner.classList.remove('hidden');
    hintMsg.classList.remove('hidden');

    if (best.isLive) {
      detectedTime.textContent = 'EN VIVO';
      detectedTime.classList.remove('hidden');
    } else if (best.currentTime > 0) {
      detectedTime.textContent = formatTime(best.currentTime);
      detectedTime.classList.remove('hidden');
    }
  } catch {
    openInPageBtn.disabled = true;
    showError('No se pudo analizar la pestaña actual.');
  }
})();
