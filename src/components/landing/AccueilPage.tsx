import React from 'react';
import { HomeFeaturedShowcase } from './HomeFeaturedShowcase';
import { HomeContinueReading } from './HomeContinueReading';
import { HeroSection } from './HeroSection';
import { HomeArtistsSection } from './HomeArtistsSection';

export const AccueilPage: React.FC = () => {
  return (
    <div>
      {/* 0. Top Artwork Showcase: Logo overlay, Dark Gradient, Synopsis & Read CTA */}
      <HomeFeaturedShowcase />

      {/* 0.5. Resume Reading Strip (auto-hidden when empty) */}
      <HomeContinueReading />

      {/* 1. Hero Presentation & APK CTA */}
      <HeroSection />

      {/* 2. Discover Registered Artist Section */}
      <HomeArtistsSection />
    </div>
  );
};
