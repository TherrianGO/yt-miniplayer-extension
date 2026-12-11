const ytFrame = document.getElementById('ytFrame');
const playerTitle = document.getElementById('playerTitle');
const emptyState = document.getElementById('emptyState');
const openYtLink = document.getElementById('openYtLink');
const toggleUrlBtn = document.getElementById('toggleUrlBtn');
const quickUrlBar = document.getElementById('quickUrlBar');
const quickUrlInput = document.getElementById('quickUrlInput');
const snapRatioBtn = document.getElementById('snapRatioBtn');
const sizeButtons = Array.from(document.querySelectorAll('.ctrl-btn[data-w]'));

function loadVideo(options) {
  const opts = typeof options === 'string' ? { videoId: options } : (options || {});
  const {
    videoId,
    startSeconds = 0,
    title = null,
    si = null,
    list = null,
    useNoCookie = false
  } = opts;

  if (!videoId) {
    ytFrame.classList.add('hidden');
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');
  ytFrame.classList.remove('hidden');
  ytFrame.src = buildEmbedUrl({
    videoId,
    startSeconds,
    autoplay: true,
    si,
    list,
    useNoCookie
  });
  ytFrame.title = title || 'YouTube video player';
  if (playerTitle) {
    playerTitle.textContent = title || 'YT MiniPlayer';
  }
  openYtLink.href = `https://www.youtube.com/watch?v=${videoId}${startSeconds > 0 ? `&t=${startSeconds}s` : ''}`;
  document.title = title ? `${title} — YT MiniPlayer` : `YT MiniPlayer — ${videoId}`;
}

sizeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const width = parseInt(btn.dataset.w, 10);
    const height = parseInt(btn.dataset.h, 10);
    chrome.runtime.sendMessage({
      type: 'RESIZE_CURRENT_WINDOW',
      payload: { width, height }
    });
  });
});

snapRatioBtn.addEventListener('click', () => {
  const outerW = window.outerWidth || 480;
  const chromeHeight = (window.outerHeight - window.innerHeight) + 32;
  const targetH = Math.round((outerW * 9) / 16) + chromeHeight;
  chrome.runtime.sendMessage({
    type: 'RESIZE_CURRENT_WINDOW',
    payload: { width: outerW, height: targetH }
  });
});

toggleUrlBtn.addEventListener('click', () => {
  quickUrlBar.classList.toggle('hidden');
  if (!quickUrlBar.classList.contains('hidden')) {
    quickUrlInput.focus();
    quickUrlInput.select();
  }
});

quickUrlBar.addEventListener('submit', (e) => {
  e.preventDefault();
  const parsed = parseYouTubeInput(quickUrlInput.value);
  if (!parsed) {
    quickUrlInput.style.borderColor = '#ff4d6d';
    return;
  }
  quickUrlInput.style.borderColor = '#30303c';
  quickUrlBar.classList.add('hidden');
  quickUrlInput.value = '';
  loadVideo(parsed);
});

let saveTimeout = null;
function scheduleSaveBounds() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    chrome.runtime.sendMessage({
      type: 'SAVE_WINDOW_BOUNDS',
      payload: {
        width: window.outerWidth,
        height: window.outerHeight,
        left: window.screenX,
        top: window.screenY
      }
    });
  }, 300);
}

window.addEventListener('resize', scheduleSaveBounds);
window.addEventListener('beforeunload', () => {
  chrome.runtime.sendMessage({
    type: 'SAVE_WINDOW_BOUNDS',
    payload: {
      width: window.outerWidth,
      height: window.outerHeight,
      left: window.screenX,
      top: window.screenY
    }
  });
});

(function init() {
  const params = new URLSearchParams(window.location.search);
  const videoId = params.get('v');
  const startSeconds = parseInt(params.get('t') || '0', 10) || 0;
  const title = params.get('title') || null;
  const si = params.get('si') || null;
  const list = params.get('list') || null;
  const useNoCookie = params.get('nocookie') === '1';
  loadVideo({ videoId, startSeconds, title, si, list, useNoCookie });
})();
