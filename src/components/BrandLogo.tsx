import { useId, useLayoutEffect, useRef, useState } from 'react';

interface BrandLogoProps {
  variant?: 'header' | 'hero' | 'footer';
}

function formatStretchedAmana(tatweels: number): string {
  const safeCount = Math.max(0, Math.min(28, Math.round(tatweels)));
  const firstHalf = Math.ceil(safeCount / 2);
  const secondHalf = Math.floor(safeCount / 2);
  return `الأم${'ـ'.repeat(firstHalf)}ان${'ـ'.repeat(secondHalf)}ة`;
}

export function BrandLogo({ variant = 'header' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const isHeader = variant === 'header';
  const isHero = variant === 'hero';

  const containerRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const subtitleRef = useRef<HTMLSpanElement>(null);
  const [heroTitleText, setHeroTitleText] = useState<string>(() =>
    formatStretchedAmana(6)
  );

  useLayoutEffect(() => {
    if (!isHero) return;

    const computeMatchedTitle = () => {
      const titleEl = titleRef.current;
      const subtitleEl = subtitleRef.current;
      if (!titleEl || !subtitleEl) return;

      const targetW = subtitleEl.getBoundingClientRect().width;
      if (targetW <= 0) return;

      const cs = window.getComputedStyle(titleEl);
      const probe = document.createElement('span');
      probe.style.position = 'fixed';
      probe.style.top = '-9999px';
      probe.style.left = '-9999px';
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      probe.style.whiteSpace = 'nowrap';
      probe.style.fontFamily = cs.fontFamily;
      probe.style.fontSize = cs.fontSize;
      probe.style.fontWeight = cs.fontWeight;
      probe.style.fontStyle = cs.fontStyle;
      probe.style.letterSpacing = '0px';
      probe.dir = 'rtl';
      document.body.appendChild(probe);

      try {
        probe.textContent = formatStretchedAmana(0);
        const baseW = probe.getBoundingClientRect().width;
        probe.textContent = formatStretchedAmana(2);
        const twoStepW = probe.getBoundingClientRect().width;
        const perTatweel = Math.max(1.5, (twoStepW - baseW) / 2);

        const approx = Math.max(0, Math.min(28, Math.round((targetW - baseW) / perTatweel)));
        let bestText = formatStretchedAmana(approx);
        let bestDiff = Number.POSITIVE_INFINITY;

        for (let n = Math.max(0, approx - 4); n <= Math.min(28, approx + 4); n++) {
          const candidate = formatStretchedAmana(n);
          probe.textContent = candidate;
          const w = probe.getBoundingClientRect().width;
          const diff = Math.abs(w - targetW);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestText = candidate;
          }
        }

        setHeroTitleText((prev) => (prev === bestText ? prev : bestText));
      } finally {
        probe.remove();
      }
    };

    computeMatchedTitle();

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) computeMatchedTitle();
    });

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => computeMatchedTitle())
        : null;
    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [isHero]);

  const iconBoxClass = isHero
    ? 'w-16 h-16 sm:w-[72px] sm:h-[72px]'
    : isHeader
    ? 'w-11 h-11 sm:w-12 sm:h-12'
    : 'w-12 h-12';

  const titleClass = isHero
    ? 'block w-full text-3xl sm:text-4xl lg:text-[44px] font-extrabold leading-none tracking-normal whitespace-nowrap text-[#0F2952] dark:text-white'
    : isHeader
    ? 'text-xl sm:text-[26px] font-extrabold leading-none tracking-tight text-[#0F2952] dark:text-white'
    : 'text-2xl font-extrabold leading-none tracking-tight text-[#0F2952] dark:text-white';

  const subtitleClass = isHero
    ? 'text-xs sm:text-sm font-bold text-[#475569] dark:text-[#93C5FD] mt-2 leading-snug'
    : isHeader
    ? 'text-[10px] sm:text-xs font-semibold text-[#475569] dark:text-[#93C5FD] mt-1 leading-tight sm:whitespace-nowrap'
    : 'text-xs font-semibold text-[#475569] dark:text-[#93C5FD] mt-1';

  const ringGradId = `alamana-ring-${uid}`;
  const goldGradId = `alamana-gold-${uid}`;
  const beamGradId = `alamana-beam-${uid}`;

  return (
    <span
      ref={containerRef}
      className="inline-flex items-center gap-2.5 sm:gap-3.5 text-right min-w-0 max-w-full select-none"
    >
      {/* Ultra-Modern Geometric Architectural Lighting & Power Monogram */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconBoxClass} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={ringGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
          <linearGradient id={goldGradId} x1="22" y1="16" x2="42" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id={beamGradId} x1="16" y1="46" x2="48" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Subtle Dark/Navy Hexagonal Core Backing */}
        <path
          d="M32 5L55.5 18.5V45.5L32 59L8.5 45.5V18.5L32 5Z"
          className="fill-[#0F2952] dark:fill-[#132B52]"
        />

        {/* Precision Outer Architectural Hexagon Frame */}
        <path
          d="M32 5L55.5 18.5V45.5L32 59L8.5 45.5V18.5L32 5Z"
          stroke={`url(#${ringGradId})`}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Open Architectural Halo Ring (Modern Lighting Fixture Silhouette) */}
        <path
          d="M18.5 29C18.5 21.5442 24.5442 15.5 32 15.5C39.4558 15.5 45.5 21.5442 45.5 29"
          stroke={`url(#${beamGradId})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Interlocking Architectural 'A' Prism & Precision Light Core */}
        <path
          d="M32 18L44.5 43H37.8L32 30.8L26.2 43H19.5L32 18Z"
          fill="#FFFFFF"
        />

        {/* Inner Kinetic Spark / Filament Diamond */}
        <path
          d="M32 28.5L36.2 36.2L32 45.5L27.8 36.2L32 28.5Z"
          fill={`url(#${goldGradId})`}
        />

        {/* Top Crown Energy Node */}
        <circle cx="32" cy="11.5" r="2.2" fill="#FDE047" />

        {/* Sleek Crimson-Gold Precision Base Accent */}
        <path
          d="M22 48.5H42"
          stroke="#EF4444"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Stacked Typographic Lockup: Large الأمانة + Gradient Rule + Subtitle Underneath */}
      <span className="flex flex-col items-start justify-center min-w-0">
        <span ref={titleRef} aria-label="الأمانة" className={titleClass}>
          {isHero ? heroTitleText : 'الأمانة'}
        </span>
        <span
          aria-hidden="true"
          className={`block h-[2px] rounded-full bg-gradient-to-l from-[#DC2626] via-[#2563EB] to-transparent dark:from-[#F87171] dark:via-[#60A5FA] ${
            isHero ? 'w-full mt-2' : 'w-14 sm:w-16 mt-1'
          }`}
        />
        <span ref={subtitleRef} className={subtitleClass}>
          للأدوات الكهربائية والإضاءة الحديثة
        </span>
      </span>
    </span>
  );
}
