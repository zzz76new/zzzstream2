import sponsorDb from './sponsorFingerprints.json';

export interface SponsorSkipRange {
  start: number;
  end: number;
  reason: string;
  confidence: number;
}

export interface SponsorFingerprintPattern {
  id: string;
  label: string;
  hostKeywords?: string[];
  pathKeywords?: string[];
  pathRegex?: string;
  frameHashes?: string[];
}

export interface HlsFilterResult {
  analyzed: boolean;
  playlistUrl: string;
  discontinuityCount: number;
  totalDuration: number;
  skipRanges: SponsorSkipRange[];
}

interface HlsSegment {
  url: string;
  host: string;
  pathname: string;
  root: string;
  duration: number;
  start: number;
  end: number;
}

interface HlsBlock {
  segments: HlsSegment[];
  start: number;
  end: number;
  duration: number;
  primaryHost: string;
  primaryRoot: string;
}

const AD_KEYWORDS = [
  '/ads/',
  '/ad/',
  '/preroll/',
  '/midroll/',
  '/sponsor/',
  'quangcao',
  'quang-cao',
  'nhacai',
  'nha-cai',
  'casino',
  'promo',
  'advert',
];

const SSAI_SEGMENT_REGEX = /^\/v\d+\/[0-9a-f]{16,}\/segment_\d+\.ts$/i;

export function resolveFirstVariantHref(masterText: string, baseUrl: string): string | null {
  const lines = masterText.split(/\r?\n/).map((line) => line.trim());
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
      for (let j = i + 1; j < lines.length; j++) {
        const candidate = lines[j];
        if (!candidate) continue;
        if (candidate.startsWith('#')) break;
        try {
          return new URL(candidate, baseUrl).href;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

// First 2 path segments identify the movie folder so subfolders like convertv9i999/*
// stay classified as part of the movie rather than an injected ad break.
function movieRootOf(url: URL): string {
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length <= 1) return '/';
  return '/' + segments.slice(0, Math.min(2, segments.length - 1)).join('/');
}

function dominantValue(values: string[]): string {
  const counts = new Map<string, number>();
  for (const val of values) counts.set(val, (counts.get(val) ?? 0) + 1);
  let best = '';
  let bestCount = -1;
  for (const [val, count] of counts) {
    if (count > bestCount) {
      best = val;
      bestCount = count;
    }
  }
  return best;
}

function loadedPatterns(): SponsorFingerprintPattern[] {
  const raw = (sponsorDb as { patterns?: unknown }).patterns;
  return Array.isArray(raw) ? (raw as SponsorFingerprintPattern[]) : [];
}

function compileRegex(source?: string): RegExp | null {
  if (!source) return null;
  try {
    return new RegExp(source, 'i');
  } catch {
    return null;
  }
}

function matchPatternForBlock(block: HlsBlock): { label: string; confidence: number } | null {
  const patterns = loadedPatterns();
  for (const pattern of patterns) {
    if (!pattern || typeof pattern !== 'object') continue;
    const hostHit = pattern.hostKeywords?.some((kw) =>
      kw && block.segments.some((seg) => seg.host.toLowerCase().includes(kw.toLowerCase())),
    );
    const pathHit = pattern.pathKeywords?.some((kw) =>
      kw && block.segments.some((seg) => seg.pathname.toLowerCase().includes(kw.toLowerCase())),
    );
    const regex = compileRegex(pattern.pathRegex);
    const regexHit = regex ? block.segments.some((seg) => regex.test(seg.pathname)) : false;

    if (hostHit || pathHit || regexHit) {
      return { label: pattern.label || 'nhà tài trợ', confidence: 0.98 };
    }
  }
  return null;
}

export function parseMediaPlaylistSponsorRanges(text: string, playlistUrl: string): HlsFilterResult {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const blocks: HlsBlock[] = [];
  let currentSegments: HlsSegment[] = [];
  let currentDuration = 0;
  let timeline = 0;
  let discontinuityCount = 0;

  const flush = () => {
    if (!currentSegments.length) return;
    const start = currentSegments[0].start;
    const end = currentSegments[currentSegments.length - 1].end;
    blocks.push({
      segments: currentSegments,
      start,
      end,
      duration: Math.max(0, end - start),
      primaryHost: dominantValue(currentSegments.map((s) => s.host)),
      primaryRoot: dominantValue(currentSegments.map((s) => s.root)),
    });
    currentSegments = [];
  };

  for (const line of lines) {
    if (!line) continue;
    if (line === '#EXT-X-DISCONTINUITY') {
      discontinuityCount++;
      flush();
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const match = line.match(/^#EXTINF:([0-9]+(?:\.[0-9]+)?)/);
      currentDuration = match ? Number.parseFloat(match[1]) : 0;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (currentDuration <= 0) continue;

    try {
      const segUrl = new URL(line, playlistUrl);
      const start = timeline;
      const end = timeline + currentDuration;
      timeline = end;
      currentSegments.push({
        url: segUrl.href,
        host: segUrl.host.toLowerCase(),
        pathname: segUrl.pathname,
        root: movieRootOf(segUrl),
        duration: currentDuration,
        start,
        end,
      });
    } catch {
      // Ignore malformed segment lines.
    } finally {
      currentDuration = 0;
    }
  }
  flush();

  if (blocks.length < 2) {
    return {
      analyzed: true,
      playlistUrl,
      discontinuityCount,
      totalDuration: Number(timeline.toFixed(2)),
      skipRanges: [],
    };
  }

  const hostDurations = new Map<string, number>();
  const rootDurations = new Map<string, number>();
  for (const block of blocks) {
    hostDurations.set(block.primaryHost, (hostDurations.get(block.primaryHost) ?? 0) + block.duration);
    rootDurations.set(block.primaryRoot, (rootDurations.get(block.primaryRoot) ?? 0) + block.duration);
  }
  const mainHost = [...hostDurations.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const mainRoot = [...rootDurations.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

  const skipRanges: SponsorSkipRange[] = [];

  for (const block of blocks) {
    if (block.duration <= 0) continue;
    if (block.primaryRoot === mainRoot && block.primaryHost === mainHost) continue;

    const customMatch = matchPatternForBlock(block);
    if (customMatch) {
      skipRanges.push({
        start: Number(block.start.toFixed(2)),
        end: Number(block.end.toFixed(2)),
        reason: customMatch.label,
        confidence: customMatch.confidence,
      });
      continue;
    }

    const ssaiInsert = block.segments.every((seg) => SSAI_SEGMENT_REGEX.test(seg.pathname));
    if (ssaiInsert) {
      skipRanges.push({
        start: Number(block.start.toFixed(2)),
        end: Number(block.end.toFixed(2)),
        reason: 'đoạn chèn nhà tài trợ',
        confidence: 0.94,
      });
      continue;
    }

    let score = 0;
    const reasons: string[] = [];
    if (block.primaryHost && mainHost && block.primaryHost !== mainHost) {
      score += 0.65;
      reasons.push('khác máy chủ CDN');
    }
    if (block.primaryRoot && mainRoot && block.primaryRoot !== mainRoot) {
      score += 0.55;
      reasons.push('khác thư mục phim');
    }
    const hasKeyword = block.segments.some((seg) => {
      const lower = seg.pathname.toLowerCase();
      return AD_KEYWORDS.some((kw) => lower.includes(kw));
    });
    if (hasKeyword) {
      score += 0.6;
      reasons.push('từ khóa quảng cáo');
    }

    if (score >= 0.6 && block.duration < timeline * 0.5) {
      skipRanges.push({
        start: Number(block.start.toFixed(2)),
        end: Number(block.end.toFixed(2)),
        reason: `nhà tài trợ (${reasons.join(', ')})`,
        confidence: Number(Math.min(0.95, score).toFixed(2)),
      });
    }
  }

  return {
    analyzed: true,
    playlistUrl,
    discontinuityCount,
    totalDuration: Number(timeline.toFixed(2)),
    skipRanges,
  };
}
