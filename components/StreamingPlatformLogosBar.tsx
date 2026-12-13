import React from 'react';
import { PlatformId } from '../services/platformCatalog.ts';
import {
  NetflixLogo,
  PrimeVideoLogo,
  DisneyPlusLogo,
  AppleTvLogo,
  MaxLogo,
  HuluLogo,
  CrunchyrollLogo,
  SonyLivLogo,
  Zee5Logo,
} from './PlatformLogos.tsx';

interface StreamingPlatformLogosBarProps {
  onSelectPlatform: (platformId: PlatformId) => void;
}

export const StreamingPlatformLogosBar: React.FC<StreamingPlatformLogosBarProps> = ({ onSelectPlatform }) => {
  const platforms: {
    id: PlatformId;
    name: string;
    logo: React.ReactNode;
  }[] = [
    { id: 'netflix', name: 'Netflix', logo: <NetflixLogo className="h-5 sm:h-6" /> },
    { id: 'prime', name: 'Prime Video', logo: <PrimeVideoLogo className="h-5 sm:h-6" /> },
    { id: 'disney', name: 'JioHotstar', logo: <DisneyPlusLogo className="h-5 sm:h-6" /> },
    { id: 'appletv', name: 'Apple TV+', logo: <AppleTvLogo className="h-5 sm:h-6" /> },
    { id: 'max', name: 'Max', logo: <MaxLogo className="h-5 sm:h-6" /> },
    { id: 'hulu', name: 'Hulu', logo: <HuluLogo className="h-5 sm:h-6" /> },
    { id: 'crunchyroll', name: 'Crunchyroll', logo: <CrunchyrollLogo className="h-5 sm:h-6" /> },
    { id: 'sonyliv', name: 'SonyLIV', logo: <SonyLivLogo className="h-5 sm:h-6" /> },
    { id: 'zee5', name: 'ZEE5', logo: <Zee5Logo className="h-5 sm:h-6" /> },
  ];

  return (
    <section
      className="px-4 sm:px-8 md:px-12 lg:px-14 mb-8 sm:mb-11 relative z-20"
      aria-label="Streaming Platform Hubs"
    >
      <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2.5 sm:gap-3">
        {platforms.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPlatform(p.id)}
            className="group flex items-center justify-center py-3 sm:py-3.5 px-2.5 bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-white/20 rounded-2xl transition-all duration-200 active:scale-[0.98] overflow-hidden"
            title={`Browse ${p.name}`}
          >
            <div className="opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-200 scale-[0.82] sm:scale-90 xl:scale-95">
              {p.logo}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

export default StreamingPlatformLogosBar;
