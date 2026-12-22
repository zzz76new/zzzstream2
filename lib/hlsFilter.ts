import { lookup } from 'node:dns';
import { get as httpGet, type IncomingMessage, type RequestOptions } from 'node:http';
import { get as httpsGet } from 'node:https';
import { BlockList, isIP } from 'node:net';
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
const MAX_REDIRECTS = 4;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const restricted = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) restricted.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as const) restricted.addSubnet(address, prefix, 'ipv6');

const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

function isPublicAddress(address: string, family: number) {
  if (family === 4) return !restricted.check(address, 'ipv4');
  return family === 6 && globalIpv6.check(address, 'ipv6') && !restricted.check(address, 'ipv6');
}

export function isSafeRemoteHlsUrl(rawUrl: string): URL | null {
  if (rawUrl.length > 4096) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
    const family = isIP(host);
    if (family ? !isPublicAddress(host, family) : !host.includes('.') || /\.(localhost|local|internal)$/.test(host)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function requestPlaylist(url: URL, signal: AbortSignal) {
  const get = url.protocol === 'https:' ? httpsGet : httpGet;
  return new Promise<IncomingMessage>((resolve, reject) => {
    const options: RequestOptions & { autoSelectFamily: boolean } = {
      agent: false,
      autoSelectFamily: false,
      signal,
      headers: {
        'user-agent': BROWSER_UA,
        accept: 'application/vnd.apple.mpegurl, application/x-mpegURL, text/plain, */*',
        'accept-encoding': 'identity',
      },
      // Let the socket use only an address checked by this lookup, while TLS verifies the original host.
      lookup(hostname, _options, callback) {
        lookup(hostname, { all: true }, (error, addresses) => {
          if (error) return callback(error, '', 0);
          const address = addresses.find(row => isPublicAddress(row.address, row.family));
          if (!address) return callback(new Error('HLS host has no public address'), '', 0);
          callback(null, address.address, address.family);
        });
      },
    };
    get(url, options, resolve).on('error', reject);
  });
}

async function fetchPlaylistText(initialUrl: URL, signal: AbortSignal) {
  let url = initialUrl;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const response = await requestPlaylist(url, signal);
    const status = response.statusCode ?? 0;
    const location = response.headers.location;
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      response.destroy();
      const next = isSafeRemoteHlsUrl(new URL(location, url).href);
      if (!next || (url.protocol === 'https:' && next.protocol !== 'https:')) return null;
      url = next;
      continue;
    }

    if (status < 200 || status >= 300 || Number(response.headers['content-length']) > MAX_PLAYLIST_BYTES) {
      response.destroy();
      return null;
    }
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
      bytes += chunk.length;
      if (bytes > MAX_PLAYLIST_BYTES) return null;
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    return text.includes('#EXTM3U') ? { url, text } : null;
  }
  return null;
}

export async function analyzeHlsSponsorRanges(rawUrl: string): Promise<HlsFilterResult> {
  const initialUrl = isSafeRemoteHlsUrl(rawUrl);
  if (!initialUrl) {
    throw new Error('URL HLS không hợp lệ hoặc không được phép truy cập.');
  }

  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const unavailable = (url: URL) => ({
    analyzed: false, playlistUrl: url.href, discontinuityCount: 0, totalDuration: 0, skipRanges: [],
  });
  const playlist = await fetchPlaylistText(initialUrl, signal);
  if (!playlist) return unavailable(initialUrl);
  if (!playlist.text.includes('#EXT-X-STREAM-INF')) {
    return parseMediaPlaylistSponsorRanges(playlist.text, playlist.url.href);
  }

  const variantHref = resolveFirstVariantHref(playlist.text, playlist.url.href);
  const variantUrl = variantHref ? isSafeRemoteHlsUrl(variantHref) : null;
  if (!variantUrl || (playlist.url.protocol === 'https:' && variantUrl.protocol !== 'https:')) return unavailable(playlist.url);
  const variant = await fetchPlaylistText(variantUrl, signal);
  return variant ? parseMediaPlaylistSponsorRanges(variant.text, variant.url.href) : unavailable(variantUrl);
}
