import React, { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { normalizeImageUrl } from '../../utils/imageUtils';

interface ImageFallbackProps {
  src: string;
  alt: string;
  className?: string;
  aspectRatioClass?: string;
  priority?: boolean;
}

export const ImageFallback: React.FC<ImageFallbackProps> = ({
  src,
  alt,
  className = '',
  aspectRatioClass = 'aspect-square',
  priority = false
}) => {
  const [hasError, setHasError] = useState(false);

  const safeSrc = normalizeImageUrl(src, '');
  const showFallback = hasError || !safeSrc;

  return (
    <div className={`relative w-full overflow-hidden bg-zinc-100 ${aspectRatioClass}`}>
      {showFallback ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200 text-zinc-400 p-4 text-center">
          <Newspaper className="w-8 h-8 text-zinc-400" />
          <span className="text-[11px] font-medium text-zinc-500 line-clamp-2">{alt}</span>
        </div>
      ) : (
        <img
          src={safeSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03] ${className}`}
        />
      )}
    </div>
  );
};
