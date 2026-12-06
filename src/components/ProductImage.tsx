import { useEffect, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { isSafeDisplayUrl } from '../utils/format';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
  outOfStock?: boolean;
  priority?: boolean;
  width?: number;
  height?: number;
}

export function ProductImage({
  src,
  alt,
  className = '',
  outOfStock = false,
  priority = false,
  width,
  height,
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const validSrc = isSafeDisplayUrl(src) ? src : '';

  if (!validSrc || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#E2E8F0] dark:bg-[#132B52] text-[#475569] dark:text-[#94A3B8] p-6 text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Lightbulb className="w-8 h-8 mb-2 text-[#1E3A8A] dark:text-[#93C5FD] opacity-80" strokeWidth={1.5} />
        <span className="text-xs font-medium line-clamp-2 max-w-[18ch]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${className} ${outOfStock ? 'grayscale-[55%] opacity-75' : ''}`}
    />
  );
}
