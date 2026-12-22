import MovieCard from '@/components/MovieCard';
import type { UnifiedMovie } from '@/types/movie';

export default function MovieGrid({ movies }: { movies: UnifiedMovie[] }) {
  return (
    <div className="streamx-tv-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {movies.map((movie) => <MovieCard key={movie.id} movie={movie} />)}
    </div>
  );
}
