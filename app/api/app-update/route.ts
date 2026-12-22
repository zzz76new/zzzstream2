export const runtime = 'nodejs';

interface GithubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GithubRelease {
  tag_name?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets?: GithubAsset[];
}

export interface PlatformReleaseInfo {
  tag: string;
  version: string;
  pageUrl: string;
  downloadUrl: string;
  fileName: string;
  publishedAt: string;
}

const REPO = 'zzz76new/zzzstream2';
const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' };

function normalizeVersion(tag: string): string {
  return tag.replace(/^tv-/, '').replace(/^v/i, '').trim();
}

function buildInfo(release: GithubRelease, asset?: GithubAsset): PlatformReleaseInfo | null {
  const tag = release.tag_name?.trim() ?? '';
  const pageUrl = release.html_url?.trim() ?? '';
  if (!tag || !pageUrl) return null;
  return {
    tag,
    version: normalizeVersion(tag),
    pageUrl,
    downloadUrl: asset?.browser_download_url?.trim() || pageUrl,
    fileName: asset?.name?.trim() || '',
    publishedAt: release.published_at ?? '',
  };
}

export async function GET() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=12`, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'zzzstream-app-update',
      },
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return Response.json(
        { error: 'github_unavailable', tv: null, mobile: null, windows: null },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const releases = (await res.json()) as GithubRelease[];
    let tv: PlatformReleaseInfo | null = null;
    let mobile: PlatformReleaseInfo | null = null;
    let windows: PlatformReleaseInfo | null = null;

    for (const release of Array.isArray(releases) ? releases : []) {
      if (release.draft || release.prerelease) continue;
      const assets = Array.isArray(release.assets) ? release.assets : [];

      if (!tv) {
        const asset = assets.find((a) => /AndroidTV|Tivi/i.test(a.name ?? '') && /\.apk$/i.test(a.name ?? ''));
        if (asset) tv = buildInfo(release, asset);
      }
      if (!mobile) {
        const asset = assets.find((a) => /Mobile|DienThoai/i.test(a.name ?? '') && /\.apk$/i.test(a.name ?? ''));
        if (asset) mobile = buildInfo(release, asset);
      }
      if (!windows) {
        const asset = assets.find((a) => /\.exe$/i.test(a.name ?? ''));
        if (asset) windows = buildInfo(release, asset);
      }
      if (tv && mobile && windows) break;
    }

    return Response.json({ tv, mobile, windows }, { headers: CACHE_HEADERS });
  } catch {
    return Response.json(
      { error: 'network_error', tv: null, mobile: null, windows: null },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
