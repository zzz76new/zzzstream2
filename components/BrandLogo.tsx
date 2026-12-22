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
        width={40}
        height={40}
        priority
        className="h-9 w-9 shrink-0 rounded-lg object-contain mix-blend-lighten sm:h-10 sm:w-10"
      />
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Zzz<span className="text-[var(--accent)]">Stream</span>
        </span>
      )}
    </span>
  );
}
