const urlInput = document.getElementById('urlInput');
const clearBtn = document.getElementById('clearBtn');
const errorMsg = document.getElementById('errorMsg');
const launchForm = document.getElementById('launchForm');
const openInPageBtn = document.getElementById('openInPageBtn');
const detectedBanner = document.getElementById('detectedBanner');
const detectedTitle = document.getElementById('detectedTitle');
const useDetectedBtn = document.getElementById('useDetectedBtn');
const recentSection = document.getElementById('recentSection');
const recentList = document.getElementById('recentList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const presetButtons = Array.from(document.querySelectorAll('.preset'));

let selectedSize = { width: 360, height: 242 };
let detectedTabUrl = null;

function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.classList.remove('hidden');
}

function clearError() {
  errorMsg.textContent = '';
  errorMsg.classList.add('hidden');
}

presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    presetButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedSize = {
      width: parseInt(btn.dataset.w, 10),
      height: parseInt(btn.dataset.h, 10)
    };
  });
});

clearBtn.addEventListener('click', () => {
  urlInput.value = '';
  clearError();
  urlInput.focus();
});

async function saveToHistory(videoId, label) {
  const { recentVideos = [] } = await chrome.storage.local.get('recentVideos');
  const filtered = recentVideos.filter((item) => item.videoId !== videoId);
  const updated = [{ videoId, label: label || videoId, ts: Date.now() }, ...filtered].slice(0, 5);
  await chrome.storage.local.set({ recentVideos: updated });
  renderHistory(updated);
}

function renderHistory(items) {
  if (!items || items.length === 0) {
    recentSection.classList.add('hidden');
    recentList.innerHTML = '';
    return;
  }
  recentSection.classList.remove('hidden');
  recentList.innerHTML = '';
  items.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'recent-item';
    li.innerHTML = `
      <img class="recent-thumb" src="${getThumbnailUrl(item.videoId)}" alt="" />
      <span class="recent-id">${item.label || item.videoId}</span>
    `;
    li.addEventListener('click', () => {
      urlInput.value = `https://www.youtube.com/watch?v=${item.videoId}`;
      clearError();
    });
    recentList.appendChild(li);
  });
}

clearHistoryBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ recentVideos: [] });
  renderHistory([]);
});

async function openFloatingWindow(parsed) {
  const response = await chrome.runtime.sendMessage({
    type: 'OPEN_FLOATING_WINDOW',
    payload: {
      videoId: parsed.videoId,
      startSeconds: parsed.startSeconds,
      width: selectedSize.width,
      height: selectedSize.height
    }
  });
  if (!response?.ok) {
    showError(response?.error || 'No se pudo abrir la ventana flotante.');
    return;
  }
  await saveToHistory(parsed.videoId, parsed.videoId);
  window.close();
}

async function openInCurrentTab(parsed) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    showError('No se puede inyectar en esta pestaña del navegador. Usa "Abrir Ventana Flotante".');
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content_player.js']
    });
    await chrome.tabs.sendMessage(tab.id, {
      type: 'YT_MINIPLAYER_INJECT',
      payload: {
        videoId: parsed.videoId,
        startSeconds: parsed.startSeconds,
        width: selectedSize.width,
        height: Math.round((selectedSize.width * 9) / 16)
      }
    });
    await saveToHistory(parsed.videoId, parsed.videoId);
    window.close();
  } catch (err) {
    showError('Esta página bloquea scripts. Usa "Abrir Ventana Flotante".');
  }
}

launchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();
  const parsed = parseYouTubeInput(urlInput.value);
  if (!parsed) {
    showError('Enlace inválido. Pega una URL de YouTube o un ID de 11 caracteres.');
    return;
  }
  await openFloatingWindow(parsed);
});

openInPageBtn.addEventListener('click', async () => {
  clearError();
  const parsed = parseYouTubeInput(urlInput.value);
  if (!parsed) {
    showError('Enlace inválido. Pega una URL de YouTube o un ID de 11 caracteres.');
    return;
  }
  await openInCurrentTab(parsed);
});

useDetectedBtn.addEventListener('click', () => {
  if (detectedTabUrl) {
    urlInput.value = detectedTabUrl;
    clearError();
  }
});

(async function init() {
  const { recentVideos = [] } = await chrome.storage.local.get('recentVideos');
  renderHistory(recentVideos);

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url) {
      const parsed = parseYouTubeInput(tab.url);
      if (parsed) {
        detectedTabUrl = tab.url;
        detectedTitle.textContent = (tab.title || parsed.videoId).replace(/ - YouTube$/, '');
        detectedBanner.classList.remove('hidden');
        if (!urlInput.value) {
          urlInput.value = tab.url;
        }
      }
    }
  } catch {
    // Ignore tab query errors
  }
})();
