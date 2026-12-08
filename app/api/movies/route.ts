import { NextResponse } from 'next/server';
import { getMovies, MovieProviderError, searchMovies } from '@/lib/api';

const providerErrors = {
  provider_timeout: { status: 504, message: 'Nguồn phim phản hồi chậm. Vui lòng thử lại.' },
  provider_rate_limit: { status: 503, message: 'Nguồn phim đang quá tải. Vui lòng thử lại sau.' },
  provider_unavailable: { status: 502, message: 'Tạm thời không tải được dữ liệu phim.' },
};

export async function GET(request: Request) {
  const keyword = new URL(request.url).searchParams.get('keyword');
  try {
    if (keyword !== null) return NextResponse.json({ items: await searchMovies(keyword, 5) });

    const lists = await Promise.allSettled([
      getMovies(), getMovies('phim-bo'), getMovies('phim-le'),
    ]);
    const [latest, series, single] = lists;
    if (latest.status === 'rejected' && series.status === 'rejected' && single.status === 'rejected') {
      throw latest.reason;
    }

    const [newMovies, seriesMovies, singleMovies] = lists.map((list) => (
      list.status === 'fulfilled' ? list.value : []
    ));
    return NextResponse.json({ newMovies, seriesMovies, singleMovies });
  } catch (error) {
    const code = error instanceof MovieProviderError ? error.code : 'provider_unavailable';
    const { status, message } = providerErrors[code];
    return NextResponse.json({ error: message, code }, { status });
  }
}
