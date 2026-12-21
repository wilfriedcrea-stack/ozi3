import React, { useState, useEffect } from 'react';
import { useData } from '../../context/DataContext';
import { normalizeImageUrl } from '../../utils/imageUtils';

export const TopBanner: React.FC = () => {
  const { siteBannerUrl } = useData();
  const bannerUrl = normalizeImageUrl(siteBannerUrl?.trim(), 'https://ozibd.net/REF.png');
  const [currentSrc, setCurrentSrc] = useState(bannerUrl);
  const [hasError, setHasError] = useState(false);

  // Synchronize when siteBannerUrl changes across devices via Firestore
  useEffect(() => {
    if (siteBannerUrl && siteBannerUrl.trim()) {
      setCurrentSrc(normalizeImageUrl(siteBannerUrl.trim(), 'https://ozibd.net/REF.png'));
      setHasError(false);
    }
  }, [siteBannerUrl]);

  const handleImageError = () => {
    if (!hasError) {
      setHasError(true);
      if (currentSrc.startsWith('https://ozibd.net/')) {
        setCurrentSrc(currentSrc.replace('https://', 'http://'));
      } else {
        setCurrentSrc('/images/ozi_mosaic_banner.jpg');
      }
    } else {
      setCurrentSrc('/images/ozi_mosaic_banner.jpg');
    }
  };

  return (
    <aside 
      id="top-image-banner"
      aria-label="Bannière Mosaïque Manga & Webtoon OZI"
      className="relative w-full bg-[#101014] select-none overflow-hidden border-none"
    >
      {/* Full width panoramic container with 3:1 aspect ratio matching 1920x640 */}
      <div className="relative w-full aspect-[3/1] min-h-[140px] max-h-[460px] overflow-hidden bg-zinc-950 flex items-center justify-center">
        <img
          src={currentSrc}
          alt="Bannière OZI BD"
          onError={handleImageError}
          className="w-full h-full object-cover object-center"
          loading="eager"
          decoding="async"
        />
      </div>
    </aside>
  );
};


