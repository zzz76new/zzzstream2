import { NextResponse } from 'next/server';
import { analyzeHlsSponsorRanges, isSafeRemoteHlsUrl } from '@/lib/hlsFilter';

export const runtime = 'nodejs';

const cacheHeaders = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' };

export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get('url')?.trim() ?? '';
  if (!url || !isSafeRemoteHlsUrl(url)) {
    return NextResponse.json(
      { error: 'Thiếu hoặc sai định dạng URL m3u8.', analyzed: false, skipRanges: [] },
      { status: 400 },
    );
  }

  try {
    const result = await analyzeHlsSponsorRanges(url);
    return NextResponse.json(result, {
      headers: result.analyzed ? cacheHeaders : { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Không phân tích được playlist HLS.', analyzed: false, skipRanges: [] },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
