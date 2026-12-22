import {
  parseMediaPlaylistSponsorRanges,
  resolveFirstVariantHref,
  type HlsFilterResult,
  type SponsorFingerprintPattern,
  type SponsorSkipRange,
} from './hlsSponsorParser';

export type { HlsFilterResult, SponsorFingerprintPattern, SponsorSkipRange };

const MAX_PLAYLIST_BYTES = 1024 * 1024;
const FETCH_TIMEOUT_MS = 6000;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '::1' || host === '0.0.0.0') return true;
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function isSafeRemoteHlsUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isPrivateOrLocalHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchPlaylistText(url: URL): Promise<string | null> {
  const response = await fetch(url.href, {
    cache: 'no-store',
    redirect: 'follow',
    headers: {
      'user-agent': BROWSER_UA,
      accept: 'application/vnd.apple.mpegurl, application/x-mpegURL, text/plain, */*',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  if (response.url && !isSafeRemoteHlsUrl(response.url)) return null;

  const contentLength = Number(response.headers.get('content-length') || '0');
  if (contentLength > MAX_PLAYLIST_BYTES) return null;

  const text = await response.text();
  if (text.length > MAX_PLAYLIST_BYTES || !text.includes('#EXTM3U')) return null;
  return text;
}

export async function analyzeHlsSponsorRanges(rawUrl: string): Promise<HlsFilterResult> {
  const initialUrl = isSafeRemoteHlsUrl(rawUrl);
  if (!initialUrl) {
    throw new Error('URL HLS không hợp lệ hoặc không được phép truy cập.');
  }

  let activeUrl = initialUrl;
  let text = await fetchPlaylistText(activeUrl);
  if (!text) {
    return { analyzed: false, playlistUrl: activeUrl.href, discontinuityCount: 0, totalDuration: 0, skipRanges: [] };
  }

  if (text.includes('#EXT-X-STREAM-INF')) {
    const variantHref = resolveFirstVariantHref(text, activeUrl.href);
    const variantUrl = variantHref ? isSafeRemoteHlsUrl(variantHref) : null;
    if (!variantUrl) {
      return { analyzed: false, playlistUrl: activeUrl.href, discontinuityCount: 0, totalDuration: 0, skipRanges: [] };
    }
    activeUrl = variantUrl;
    text = await fetchPlaylistText(activeUrl);
    if (!text) {
      return { analyzed: false, playlistUrl: activeUrl.href, discontinuityCount: 0, totalDuration: 0, skipRanges: [] };
    }
  }

  return parseMediaPlaylistSponsorRanges(text, activeUrl.href);
}
