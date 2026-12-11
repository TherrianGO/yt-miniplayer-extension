/**
 * Parses a YouTube URL or 11-char video ID and extracts { videoId, startSeconds }.
 * Returns null if invalid.
 */
function parseYouTubeInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Raw 11-char YouTube ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, startSeconds: 0 };
  }

  let url;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const allowedHosts = [
    'youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtube-nocookie.com',
    'youtu.be'
  ];
  if (!allowedHosts.includes(host)) return null;

  let videoId = null;
  const pathParts = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    videoId = pathParts[0] || null;
  } else if (url.searchParams.has('v')) {
    videoId = url.searchParams.get('v');
  } else if (pathParts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(pathParts[0])) {
    videoId = pathParts[1];
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return null;
  }

  const startRaw = url.searchParams.get('t') || url.searchParams.get('start') || '';
  const startSeconds = parseTimeParam(startRaw);

  return { videoId, startSeconds };
}

function parseTimeParam(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return parseInt(value, 10);

  const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return hours * 3600 + minutes * 60 + seconds;
}

function buildEmbedUrl(videoId, startSeconds = 0, autoplay = true) {
  const params = new URLSearchParams({
    autoplay: autoplay ? '1' : '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1'
  });
  if (startSeconds > 0) {
    params.set('start', String(startSeconds));
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

function getThumbnailUrl(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}
