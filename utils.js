function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/**
 * Parses a YouTube URL, <iframe> embed snippet, or 11-char video ID.
 * Extracts { videoId, startSeconds, title, si, list, useNoCookie }.
 * Returns null if invalid.
 */
function parseYouTubeInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let trimmed = rawInput.trim();
  if (!trimmed) return null;

  let extractedTitle = null;

  // Support pasting a full <iframe ... src="..."></iframe> snippet
  if (/<iframe\b/i.test(trimmed)) {
    const srcMatch = trimmed.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (!srcMatch) return null;
    const titleMatch = trimmed.match(/\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (titleMatch) {
      extractedTitle = decodeHtmlEntities(titleMatch[1] ?? titleMatch[2] ?? '').trim() || null;
    }
    trimmed = decodeHtmlEntities(srcMatch[1] || srcMatch[2] || srcMatch[3] || '').trim();
    if (!trimmed) return null;
  }

  // Raw 11-char YouTube ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      videoId: trimmed,
      startSeconds: 0,
      title: extractedTitle,
      si: null,
      list: null,
      useNoCookie: false
    };
  }

  let url;
  try {
    const normalized = trimmed.startsWith('//')
      ? `https:${trimmed}`
      : trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;
    url = new URL(normalized);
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
  const si = url.searchParams.get('si') || null;
  const list = url.searchParams.get('list') || null;
  const useNoCookie = host === 'youtube-nocookie.com';

  return {
    videoId,
    startSeconds,
    title: extractedTitle,
    si,
    list,
    useNoCookie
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

function buildEmbedUrl(videoOrOptions, startSeconds = 0, autoplay = true) {
  const opts = typeof videoOrOptions === 'object' && videoOrOptions !== null
    ? videoOrOptions
    : { videoId: videoOrOptions, startSeconds, autoplay };

  const videoId = opts.videoId;
  const start = opts.startSeconds ?? startSeconds ?? 0;
  const shouldAutoplay = opts.autoplay ?? autoplay;
  const domain = opts.useNoCookie ? 'www.youtube-nocookie.com' : 'www.youtube.com';

  const params = new URLSearchParams({
    autoplay: shouldAutoplay ? '1' : '0',
    rel: '0',
    playsinline: '1'
  });
  if (start > 0) {
    params.set('start', String(start));
  }
  if (opts.si) {
    params.set('si', opts.si);
  }
  if (opts.list) {
    params.set('list', opts.list);
  }
  return `https://${domain}/embed/${videoId}?${params.toString()}`;
}

function getThumbnailUrl(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}
