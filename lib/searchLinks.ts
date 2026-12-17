export interface AppliedFilters {
  category: string;
  year: string;
  lang: string;
}

export function buildSearchHref(keyword: string, filters: Partial<AppliedFilters>, page?: number) {
  const params = new URLSearchParams();
  if (keyword.trim()) params.set('keyword', keyword.trim());
  if (filters.category) params.set('category', filters.category);
  if (filters.year) params.set('year', filters.year);
  if (filters.lang) params.set('lang', filters.lang);
  if (page && page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/tim-kiem?${query}` : '/tim-kiem';
}
