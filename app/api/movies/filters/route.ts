import { getMovieTaxonomy } from '@/lib/api';
import { movieApiError, movieErrorResponse } from '@/lib/movieApiErrors';

export async function GET() {
  const [categories, countries] = await Promise.allSettled([
    getMovieTaxonomy('the-loai'), getMovieTaxonomy('quoc-gia'),
  ]);
  if (categories.status === 'rejected' && countries.status === 'rejected') {
    return movieErrorResponse(movieApiError(categories.reason).code);
  }
  const errors = [categories, countries].flatMap((result, index) => {
    if (result.status === 'fulfilled') return [];
    const { code, message } = movieApiError(result.reason);
    return [{ section: index === 0 ? 'categories' : 'countries', code, message }];
  });
  return Response.json({
    categories: categories.status === 'fulfilled' ? categories.value : [],
    countries: countries.status === 'fulfilled' ? countries.value : [],
    partial: errors.length > 0,
    errors,
  });
}
