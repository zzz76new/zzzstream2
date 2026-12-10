import Image from 'next/image';
import icon from '@/app/icon.png';

export default function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`streamx-brand ${className}`}>
      <Image src={icon} alt="" width={icon.width} height={icon.height} loading="eager" className="streamx-brand-icon" />
      <span>Stream<span className="streamx-brand-x">X</span></span>
    </span>
  );
}
