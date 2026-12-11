/**
 * Parses a YouTube tab URL and extracts { videoId, startSeconds }.
 * Returns null if the URL is not a supported YouTube video page.
 */
function parseYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const allowedHosts = ['youtube.com', 'm.youtube.com', 'music.youtube.com'];
  if (!allowedHosts.includes(host)) return null;

  let videoId = null;
  const pathParts = url.pathname.split('/').filter(Boolean);

  if (url.searchParams.has('v')) {
    videoId = url.searchParams.get('v');
  } else if (pathParts.length >= 2 && ['shorts', 'live', 'embed'].includes(pathParts[0])) {
    videoId = pathParts[1];
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return null;
  }

  const startRaw = url.searchParams.get('t') || url.searchParams.get('start') || '';
  return {
    videoId,
    startSeconds: parseTimeParam(startRaw)
  };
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
