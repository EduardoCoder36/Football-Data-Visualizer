'use client';

import React, { useId } from 'react';

export interface SplitPitchLogoProps {
  /** Pixel width and height of the icon mark. Defaults to 36. */
  size?: number;
  /** Whether to render the "SPLIT PITCH" wordmark next to the icon. */
  showWordmark?: boolean;
  /** Whether to render the tagline beneath the wordmark (requires showWordmark). */
  showTagline?: boolean;
  /** Color treatment for the wordmark text. Defaults to 'auto' (follows theme). */
  variant?: 'auto' | 'light' | 'dark';
  /** Additional classes applied to the outer wrapper. */
  className?: string;
}

export function SplitPitchLogo({
  size = 36,
  showWordmark = false,
  showTagline = false,
  variant = 'auto',
  className = '',
}: SplitPitchLogoProps) {
  const uid = useId().replace(/:/g, '');
  const ids = {
    frameClip: `sp-frame-${uid}`,
    pitchClip: `sp-pitch-${uid}`,
    dataClip: `sp-data-${uid}`,
    pitchGrad: `sp-pitch-grad-${uid}`,
    dataGrad: `sp-data-grad-${uid}`,
    dividerGrad: `sp-divider-grad-${uid}`,
    greenArea: `sp-green-area-${uid}`,
    cyanArea: `sp-cyan-area-${uid}`,
  };

  const wordmarkPrimaryClass =
    variant === 'dark'
      ? 'text-white'
      : variant === 'light'
        ? 'text-slate-900'
        : 'text-slate-900 dark:text-white';

  const wordmarkAccentClass =
    variant === 'dark'
      ? 'text-brand-green'
      : variant === 'light'
        ? 'text-brand-green-day'
        : 'text-brand-green-day dark:text-brand-green';

  const taglineClass =
    variant === 'dark'
      ? 'text-slate-300'
      : variant === 'light'
        ? 'text-slate-600'
        : 'text-slate-600 dark:text-slate-400';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={showWordmark ? undefined : 'SplitPitch'}
        aria-hidden={showWordmark ? true : undefined}
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <clipPath id={ids.frameClip}>
            <rect x="2" y="2" width="60" height="60" rx="14" />
          </clipPath>
          <clipPath id={ids.pitchClip}>
            <polygon points="0,0 64,0 0,64" />
          </clipPath>
          <clipPath id={ids.dataClip}>
            <polygon points="64,0 64,64 0,64" />
          </clipPath>
          <linearGradient id={ids.pitchGrad} x1="4" y1="4" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00E061" />
            <stop offset="55%" stopColor="#00C853" />
            <stop offset="100%" stopColor="#00963E" />
          </linearGradient>
          <linearGradient id={ids.dataGrad} x1="16" y1="16" x2="62" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#161B22" />
            <stop offset="100%" stopColor="#0D1117" />
          </linearGradient>
          <linearGradient id={ids.dividerGrad} x1="6" y1="58" x2="58" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00D2FC" />
            <stop offset="50%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#00C853" />
          </linearGradient>
          <linearGradient id={ids.greenArea} x1="36" y1="24" x2="36" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00C853" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#00C853" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={ids.cyanArea} x1="38" y1="34" x2="38" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00D2FC" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#00D2FC" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${ids.frameClip})`}>
          {/* Upper-left Pitch Half */}
          <g clipPath={`url(#${ids.pitchClip})`}>
            <rect x="0" y="0" width="64" height="64" fill={`url(#${ids.pitchGrad})`} />
            {/* Subtle summer stadium vertical turf mowing stripes (horizontal pitch) */}
            <rect x="8" y="0" width="8" height="64" fill="#FFFFFF" fillOpacity="0.09" />
            <rect x="24" y="0" width="8" height="64" fill="#FFFFFF" fillOpacity="0.09" />
            <rect x="40" y="0" width="8" height="64" fill="#FFFFFF" fillOpacity="0.09" />

            {/* Crisp white horizontal pitch touchline, left penalty box & centre circle */}
            <rect
              x="8"
              y="10"
              width="48"
              height="44"
              rx="2"
              stroke="#FFFFFF"
              strokeOpacity="0.88"
              strokeWidth="2"
            />
            {/* Left penalty area */}
            <rect
              x="8"
              y="20"
              width="11"
              height="24"
              stroke="#FFFFFF"
              strokeOpacity="0.86"
              strokeWidth="1.75"
            />
            {/* Left six-yard box */}
            <rect
              x="8"
              y="26"
              width="5"
              height="12"
              stroke="#FFFFFF"
              strokeOpacity="0.86"
              strokeWidth="1.5"
            />
            {/* Penalty arc opening right */}
            <path
              d="M19 27.5 A5.5 5.5 0 0 1 19 36.5"
              stroke="#FFFFFF"
              strokeOpacity="0.84"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Vertical halfway line & centre circle */}
            <line
              x1="32"
              y1="10"
              x2="32"
              y2="54"
              stroke="#FFFFFF"
              strokeOpacity="0.88"
              strokeWidth="1.75"
            />
            <circle
              cx="32"
              cy="32"
              r="7.5"
              stroke="#FFFFFF"
              strokeOpacity="0.88"
              strokeWidth="1.75"
            />
            <circle cx="32" cy="32" r="1.6" fill="#FFFFFF" />
          </g>

          {/* Lower-right Analytics Half */}
          <g clipPath={`url(#${ids.dataClip})`}>
            <rect x="0" y="0" width="64" height="64" fill={`url(#${ids.dataGrad})`} />

            {/* Subtle Cyan Analytics Coordinate Grid */}
            <g stroke="#00D2FC" strokeOpacity="0.16" strokeWidth="1">
              <line x1="16" y1="54" x2="58" y2="54" />
              <line x1="24" y1="45" x2="58" y2="45" />
              <line x1="33" y1="36" x2="58" y2="36" />
              <line x1="42" y1="27" x2="58" y2="27" />
              <line x1="27" y1="38" x2="27" y2="60" />
              <line x1="36" y1="29" x2="36" y2="60" />
              <line x1="45" y1="20" x2="45" y2="60" />
              <line x1="54" y1="11" x2="54" y2="60" />
            </g>

            {/* Area fills beneath trajectories */}
            <path
              d="M20 56 L30 50 L40 46 L50 38 L56 34 L56 62 L20 62 Z"
              fill={`url(#${ids.cyanArea})`}
            />
            <path
              d="M22 55 L31 48 L39 42 L47 31 L56 21 L56 62 L22 62 Z"
              fill={`url(#${ids.greenArea})`}
            />

            {/* Baseline Cyan trajectory */}
            <path
              d="M20 56 L30 50 L40 46 L50 38 L56 34"
              stroke="#00D2FC"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="56" cy="34" r="2.2" fill="#00D2FC" />

            {/* Analytics Green upward trajectory */}
            <path
              d="M22 55 L31 48 L39 42 L47 31 L56 21"
              stroke="#00C853"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="47" cy="31" r="2" fill="#0D1117" stroke="#00C853" strokeWidth="1.6" />
            <circle cx="56" cy="21" r="2.6" fill="#00C853" />
          </g>

          {/* Diagonal Split Divider */}
          <line
            x1="2"
            y1="62"
            x2="62"
            y2="2"
            stroke={`url(#${ids.dividerGrad})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>

        {/* Outer crisp rounded frame border */}
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="inline-flex items-baseline gap-1 text-lg font-black tracking-tight sm:text-xl">
            <span className={wordmarkPrimaryClass}>SPLIT</span>
            <span className={wordmarkAccentClass}>PITCH</span>
          </span>
          {showTagline && (
            <span className={`mt-1 text-[11px] font-medium tracking-wide ${taglineClass}`}>
              Every matchday, measured against history
            </span>
          )}
        </span>
      )}
    </span>
  );
}
