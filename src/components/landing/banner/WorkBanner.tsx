import React, { useState, useEffect } from 'react';
import { Series } from '../../../types';
import { WorkBannerIdentity } from './WorkBannerIdentity';
import { WorkBannerFallback } from './WorkBannerFallback';
import { normalizeImageUrl } from '../../../utils/imageUtils';

interface WorkBannerProps {
  work: Series;
  isLoading?: boolean;
  className?: string;
  onReadFirstChapter?: () => void;
  ctaLabel?: string;
}

export const WorkBanner: React.FC<WorkBannerProps> = ({
  work,
  isLoading = false,
  className = '',
  onReadFirstChapter,
  ctaLabel
}) => {
  const [bgImageError, setBgImageError] = useState(false);
  const [mobileCoverError, setMobileCoverError] = useState(false);

  const normalizedBanner = normalizeImageUrl(work?.bannerUrl);
  const normalizedCover = normalizeImageUrl(work?.coverUrl);
  const normalizedMobileCover = normalizeImageUrl(work?.mobileCoverUrl);

  useEffect(() => {
    setBgImageError(false);
  }, [work?.id, normalizedBanner, normalizedCover]);

  useEffect(() => {
    setMobileCoverError(false);
  }, [work?.id, normalizedMobileCover, normalizedCover]);

  if (isLoading || !work) {
    return <WorkBannerFallback className={className} />;
  }

  // Determine optimal background image with strict fallback chain
  const projectFallback = '/images/ozi_mosaic_banner.jpg';
  const hasBanner = Boolean(normalizedBanner);
  const displayBg = (!bgImageError && (hasBanner ? normalizedBanner : normalizedCover)) || normalizedCover || projectFallback;
  const mobileCoverSrc =
    (!mobileCoverError && (normalizedMobileCover || normalizedCover)) ||
    projectFallback;

  return (
    <div
      id="work-main-banner"
      className={`work-banner block relative w-full overflow-hidden bg-black md:bg-[#0c0d14] select-none ${className}`}
      style={{
        minHeight: '270px'
      }}
    >
      {/* 1. Full-width Background Image (Desktop & Tablet only, hidden on mobile) */}
      <img
        src={displayBg}
        alt={`Bannière de l'œuvre ${work.title}`}
        onError={() => setBgImageError(true)}
        referrerPolicy="no-referrer"
        className="work-banner__background hidden md:block absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-opacity duration-300"
      />

      {/* 2. Responsive Content Container */}
      <div className="relative z-10 max-w-7xl mx-auto w-full min-h-[270px] sm:min-h-[320px] md:min-h-[360px] px-4 sm:px-6 lg:px-8 pt-6 pb-8 sm:py-8 flex flex-col justify-between">
        
        {/* DESKTOP LAYOUT (>= 768px): Centered Content with Left Decorative Anchor Zone */}
        <div className="hidden md:grid md:grid-cols-12 items-center w-full my-auto gap-4">
          
          {/* Left Decorative/Cover Zone (if not a wide native banner) */}
          <div className="md:col-span-3 flex items-center justify-start">
            {!hasBanner && normalizedCover && (
              <div className="w-20 h-28 lg:w-24 lg:h-34 rounded-xl overflow-hidden shadow-2xl border border-white/20 bg-zinc-900 shrink-0">
                <img
                  src={normalizedCover}
                  alt={work.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Center Identity (Social, Title H1, Author ⓘ, Read Chapter 1 CTA) */}
          <div className="md:col-span-6 flex flex-col items-center justify-center text-center">
            <WorkBannerIdentity series={work} onReadFirstChapter={onReadFirstChapter} ctaLabel={ctaLabel} />
          </div>

          {/* Right Spacer for optical centering */}
          <div className="md:col-span-3" />

        </div>

        {/* MOBILE LAYOUT (< 768px): Portrait Cover above Title & Actions (no background banner) */}
        <div className="md:hidden flex flex-col items-center justify-center flex-1 gap-5 py-2">
          <div className="w-52 sm:w-60 aspect-[2/3] overflow-hidden rounded-none bg-zinc-900 shadow-2xl shrink-0">
            <img
              src={mobileCoverSrc}
              alt={work.title}
              onError={() => setMobileCoverError(true)}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-none block"
            />
          </div>

          {/* Mobile Center Identity */}
          <WorkBannerIdentity series={work} className="w-full" onReadFirstChapter={onReadFirstChapter} ctaLabel={ctaLabel} />
        </div>

      </div>
    </div>
  );
};
