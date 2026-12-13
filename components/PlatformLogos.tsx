import React from 'react';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const NetflixLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center select-none ${className}`}>
    <span className="font-black text-red-600 tracking-wider text-2xl md:text-3xl uppercase font-sans drop-shadow-[0_2px_10px_rgba(229,9,20,0.4)]">
      NETFLIX
    </span>
  </div>
);

export const NetflixNIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-10' }) => (
  <svg viewBox="0 0 24 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path d="M0 0H7.5V40H0V0Z" fill="#B81D24" />
    <path d="M16.5 0H24V40H16.5V0Z" fill="#B81D24" />
    <path d="M0 0H7.5L24 40H16.5L0 0Z" fill="#E50914" />
  </svg>
);

export const PrimeVideoLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center space-x-1 select-none ${className}`}>
    <div className="relative inline-block">
      <span className="font-extrabold text-white text-xl md:text-2xl tracking-tight">prime</span>
      <span className="font-bold text-[#00A8E1] text-xl md:text-2xl ml-1 tracking-tight">video</span>
      {/* Prime smile arrow curve */}
      <svg viewBox="0 0 80 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-3 -mt-0.5">
        <path d="M4 4C24 13 56 13 76 4" stroke="#00A8E1" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M72 1L77 4L73 8" fill="#00A8E1" stroke="#00A8E1" strokeWidth="1" />
      </svg>
    </div>
  </div>
);

export const JioHotstarStarIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path
      d="M21 2L23.2 15.2L35.5 10.5L25.8 19.6L34.5 27.2L22.6 23.2L19 38L16.8 24.8L4.5 29.5L14.2 20.4L5.5 12.8L17.4 16.8L21 2Z"
      fill="currentColor"
    />
  </svg>
);

export const JioHotstarLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center gap-1.5 select-none ${className}`}>
    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#0e74ff] via-[#7c2ae8] to-[#e11d74] flex items-center justify-center text-white shadow-[0_0_14px_rgba(225,29,116,0.45)] shrink-0">
      <JioHotstarStarIcon className="w-4 h-4" />
    </span>
    <span className="font-bold text-white text-base sm:text-lg tracking-tight whitespace-nowrap">
      JioHotstar
    </span>
  </div>
);

export const DisneyPlusLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <JioHotstarLogo className={className} />
);

export const AppleTvLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center space-x-1 select-none text-white ${className}`}>
    <svg viewBox="0 0 170 170" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6 -mt-0.5">
      <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.69-3.04-7.68-7.85-11.97-14.42-6.19-9.56-11.05-20.66-14.58-33.3-3.53-12.65-5.3-24.3-5.3-34.96 0-14.24 3.53-26.06 10.59-35.47 7.06-9.41 16.03-14.24 26.92-14.49 4.35 0 9.38 1.18 15.08 3.53 5.71 2.36 9.49 3.53 11.35 3.53 1.62 0 5.46-1.24 11.53-3.71 6.07-2.47 11.19-3.59 15.35-3.36 12.24.64 22.06 5.34 29.47 14.12-10.7 6.47-15.94 15.42-15.71 26.83.24 8.94 3.76 16.35 10.59 22.24 6.82 5.88 14.82 9.17 24 9.88-2.12 6.35-4.7 12.59-7.76 18.7zM119.22 33.7c0-7.41 2.65-14.35 7.94-20.82 5.3-6.47 11.88-10.47 19.76-12-0.23 7.88-3.06 15.11-8.47 21.7-5.41 6.59-12.12 10.3-20.12 11.12.23-.7.89-1.5 1.99-2.4 1.11-.9 2.06-1.74 2.87-2.52-2.73-4.22-3.97-10.54-3.97-15.08z" />
    </svg>
    <span className="font-bold text-lg md:text-xl tracking-tight">tv+</span>
  </div>
);

export const MaxLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center select-none ${className}`}>
    <span className="font-black text-white text-2xl md:text-3xl tracking-widest uppercase italic drop-shadow-[0_0_15px_rgba(123,44,191,0.6)]">
      MAX
    </span>
  </div>
);

export const HuluLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center select-none ${className}`}>
    <span className="font-black text-[#1CE783] text-2xl md:text-3xl tracking-tighter lowercase drop-shadow-[0_0_12px_rgba(28,231,131,0.5)]">
      hulu
    </span>
  </div>
);

export const CrunchyrollLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center gap-1.5 select-none ${className}`}>
    <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6 shrink-0">
      <circle cx="16" cy="16" r="14" fill="#F47521" />
      <circle cx="17.5" cy="16" r="9" fill="#000000" />
      <circle cx="20" cy="14" r="5" fill="#F47521" />
    </svg>
    <span className="font-extrabold text-[#F47521] text-base sm:text-lg tracking-tight whitespace-nowrap">
      crunchyroll
    </span>
  </div>
);

export const SonyLivGoldMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-auto' }) => (
  <svg
    viewBox="0 0 84 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="SonyLIV"
  >
    <defs>
      <linearGradient id="sonylivGoldGrad" x1="0" y1="0" x2="84" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFE14D" />
        <stop offset="50%" stopColor="#FF9E00" />
        <stop offset="100%" stopColor="#F97316" />
      </linearGradient>
    </defs>
    {/* Bold L */}
    <path d="M4 5H13.2V24.8H24.5V32H4V5Z" fill="url(#sonylivGoldGrad)" />
    {/* Bold I */}
    <path d="M28.5 11.5H37.2V32H28.5V11.5Z" fill="url(#sonylivGoldGrad)" />
    <circle cx="32.85" cy="6.2" r="4.3" fill="url(#sonylivGoldGrad)" />
    {/* Signature angled V swoosh */}
    <path
      d="M41.5 11.5H51.2L57.5 24.4L67.8 4.2H79.5L62.2 32H52.5L41.5 11.5Z"
      fill="url(#sonylivGoldGrad)"
    />
  </svg>
);

export const SonyLivLogo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center gap-1.5 select-none ${className}`}>
    <span className="font-semibold text-white/95 text-sm sm:text-base tracking-tight">Sony</span>
    <SonyLivGoldMark className="h-5 sm:h-6 w-auto" />
  </div>
);

export const Zee5RingMark: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-label="ZEE5">
    <defs>
      <linearGradient id="zee5Arc1" x1="4" y1="6" x2="38" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#00E5A0" />
        <stop offset="32%" stopColor="#FFD60A" />
        <stop offset="65%" stopColor="#FF4D6D" />
        <stop offset="100%" stopColor="#8230C6" />
      </linearGradient>
    </defs>
    <circle cx="22" cy="22" r="19" fill="#0F0617" />
    <circle
      cx="22"
      cy="22"
      r="17.5"
      stroke="url(#zee5Arc1)"
      strokeWidth="3.2"
      strokeDasharray="94 18"
      strokeLinecap="round"
    />
    <circle cx="22" cy="22" r="14" stroke="#8230C6" strokeOpacity="0.45" strokeWidth="1" />
    <text
      x="22"
      y="25.8"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="10.5"
      fontWeight="900"
      letterSpacing="0.4"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      ZEE5
    </text>
  </svg>
);

export const Zee5Logo: React.FC<LogoProps> = ({ className = 'h-7' }) => (
  <div className={`flex items-center gap-2 select-none ${className}`}>
    <Zee5RingMark className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
    <span className="font-black text-white text-base sm:text-lg tracking-wider whitespace-nowrap">
      ZEE5
    </span>
  </div>
);

