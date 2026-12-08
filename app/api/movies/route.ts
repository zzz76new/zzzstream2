import { NextResponse } from 'next/server';
import { getMovies, searchMovies } from '@/lib/api';

export async function GET(request: Request) {
  const keyword = new URL(request.url).searchParams.get('keyword');
  try {
    if (keyword !== null) return NextResponse.json({ items: await searchMovies(keyword, 5) });

    const lists = await Promise.allSettled([
      getMovies(), getMovies('phim-bo'), getMovies('phim-le'),
    ]);
    if (lists.every((list) => list.status === 'rejected')) throw new Error('Movie lists unavailable');

    const [newMovies, seriesMovies, singleMovies] = lists.map((list) => (
      list.status === 'fulfilled' ? list.value : []
    ));
    return NextResponse.json({ newMovies, seriesMovies, singleMovies });
  } catch {
    return NextResponse.json({ error: 'Tạm thời không tải được dữ liệu phim.' }, { status: 502 });
  }
}
