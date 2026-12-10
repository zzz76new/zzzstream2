'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import BrandLogo from './BrandLogo';

const introKey = 'streamx:brand-intro:v2';
let playedInDocument = false;

export default function BrandIntro() {
  return usePathname() === '/' ? <HomeIntro /> : null;
}

function HomeIntro() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (playedInDocument || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let timeout: number | undefined;
    const frame = requestAnimationFrame(() => {
      try {
        if (sessionStorage.getItem(introKey)) return;
        sessionStorage.setItem(introKey, '1');
      } catch {
        // A blocked storage API still allows a single intro in this document.
      }
      playedInDocument = true;
      setVisible(true);
      // Remove the overlay even if the browser does not fire animationend.
      timeout = window.setTimeout(() => setVisible(false), 2500);
    });

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, []);

  if (!visible) return null;

  return (
    <div aria-hidden="true" className="streamx-intro" onAnimationEnd={(event) => {
      if (event.target === event.currentTarget) setVisible(false);
    }}>
      <BrandLogo />
    </div>
  );
}
