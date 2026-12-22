import Image from 'next/image';
import icon from '@/app/icon.png';

export default function BrandLogo({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <Image
        src={icon}
        alt="ZzzStream"
        width={48}
        height={48}
        priority
        className="h-10 w-10 shrink-0 rounded-lg object-contain mix-blend-lighten sm:h-12 sm:w-12"
      />
      {!compact && (
        <span className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap sm:text-[1.4rem]">
          Zzz<span className="text-[var(--accent)]">Stream</span>
        </span>
      )}
    </span>
  );
}
