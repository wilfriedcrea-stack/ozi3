import React, { useState, useEffect } from 'react';
import { normalizeImageUrl } from '../../../utils/imageUtils';

interface ChapterThumbnailProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}

const DEFAULT_THUMB_FALLBACK = '/images/ozi_mosaic_banner.jpg';

export const ChapterThumbnail: React.FC<ChapterThumbnailProps> = ({
  src,
  fallbackSrc,
  alt,
  className = ''
}) => {
  const normalizedPrimary = normalizeImageUrl(src);
  const normalizedFallback = normalizeImageUrl(fallbackSrc);
  const [stage, setStage] = useState<'primary' | 'fallback' | 'default'>('primary');

  useEffect(() => {
    setStage('primary');
  }, [normalizedPrimary, normalizedFallback]);

  const displaySrc =
    stage === 'primary' && normalizedPrimary
      ? normalizedPrimary
      : stage !== 'default' && normalizedFallback
      ? normalizedFallback
      : DEFAULT_THUMB_FALLBACK;

  const handleError = () => {
    if (stage === 'primary' && normalizedFallback && normalizedFallback !== normalizedPrimary) {
      setStage('fallback');
    } else if (stage !== 'default') {
      setStage('default');
    }
  };

  return (
    <div className={`relative bg-[#000000] shrink-0 overflow-hidden select-none ${className}`}>
      <img
        src={displaySrc}
        alt={alt || 'Miniature du chapitre'}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={handleError}
        className="w-full h-full object-cover bg-[#000000]"
      />
    </div>
  );
};
