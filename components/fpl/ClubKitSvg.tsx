import React, { useId } from 'react';
import { getClubKit } from '@/constants/clubKits';

export interface ClubKitSvgProps {
  teamId: number;
  isGk?: boolean;
  size?: number;
  className?: string;
  title?: string;
}

export function ClubKitSvg({
  teamId,
  isGk = false,
  size = 38,
  className = '',
  title,
}: ClubKitSvgProps) {
  const uid = useId().replace(/:/g, '');
  const kit = getClubKit(teamId);
  const clipId = `kit-clip-${uid}`;

  const bodyColor = isGk ? kit.gkPrimary : kit.primary;
  const accentColor = isGk ? kit.gkSecondary : kit.secondary;
  const collarColor = isGk ? '#FFFFFF' : kit.collar;
  const sleeveColor =
    !isGk && kit.pattern === 'solid' && kit.primary !== kit.secondary
      ? kit.secondary
      : bodyColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`drop-shadow-sm ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M20 10 L44 10 L58 21 L51 32 L45 28 L45 55 C45 56.6 43.6 58 42 58 L22 58 C20.4 58 19 56.6 19 55 L19 28 L13 32 L6 21 Z" />
        </clipPath>
      </defs>

      {/* Main shirt torso & sleeves clipped */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={bodyColor} />

        {/* Contrasting sleeves for classic raglan/two-tone kits (e.g., Arsenal, Spurs, Fulham) */}
        {!isGk && kit.pattern === 'solid' && kit.primary !== kit.secondary && (
          <>
            <path d="M0 8 L20 10 L19 34 L0 36 Z" fill={sleeveColor} />
            <path d="M64 8 L44 10 L45 34 L64 36 Z" fill={sleeveColor} />
          </>
        )}

        {/* Vertical stripes pattern */}
        {!isGk && kit.pattern === 'stripes' && (
          <>
            <rect x="22" y="8" width="5" height="52" fill={accentColor} />
            <rect x="30" y="8" width="4" height="52" fill={accentColor} />
            <rect x="37" y="8" width="5" height="52" fill={accentColor} />
          </>
        )}

        {/* Subtle GK diagonal sash accent */}
        {isGk && (
          <path
            d="M14 58 L46 10 L54 10 L22 58 Z"
            fill={accentColor}
            fillOpacity="0.28"
          />
        )}

        {/* Subtle depth shading on sides */}
        <rect x="19" y="27" width="3" height="32" fill="#000000" fillOpacity="0.12" />
        <rect x="42" y="27" width="3" height="32" fill="#000000" fillOpacity="0.12" />

        {/* Sleeve cuff trims */}
        <path d="M6 21 L13 32" stroke={collarColor} strokeWidth="2.5" strokeOpacity="0.9" />
        <path d="M58 21 L51 32" stroke={collarColor} strokeWidth="2.5" strokeOpacity="0.9" />
      </g>

      {/* Collar cutout & outline */}
      <path d="M23 10 Q32 20 41 10" fill="#0F172A" fillOpacity="0.25" />
      <path
        d="M23 10 Q32 20 41 10"
        stroke={collarColor}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Crisp shirt outer stroke for visibility on grass & light/dark backgrounds */}
      <path
        d="M20 10 L44 10 L58 21 L51 32 L45 28 L45 55 C45 56.6 43.6 58 42 58 L22 58 C20.4 58 19 56.6 19 55 L19 28 L13 32 L6 21 Z"
        stroke="#0F172A"
        strokeOpacity="0.45"
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
