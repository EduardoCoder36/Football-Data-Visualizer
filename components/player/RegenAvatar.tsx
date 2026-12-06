'use client';

import React, { useEffect, useState } from 'react';
import GenericTeamCrest, { getClubCrestStyle } from '@/components/analytics/GenericTeamCrest';

export interface RegenAvatarProps {
  fplId?: number | null;
  portraitUrl?: string | null;
  faceSeed?: string | null;
  fallbackName?: string;
  size?: number;
  alt?: string;
  teamColor?: string;
  team?: {
    id: number;
    name: string;
    tla?: string | null;
  } | null;
  showClubBadge?: boolean;
  priority?: boolean;
  className?: string;
}

type AvatarStage = 'portrait' | 'dicebear' | 'monogram';

export const RegenAvatar: React.FC<RegenAvatarProps> = ({
  fplId = null,
  portraitUrl = null,
  faceSeed,
  fallbackName,
  size = 96,
  alt = 'Player pixel avatar',
  teamColor,
  team = null,
  showClubBadge = false,
  priority = false,
  className = '',
}) => {
  const safeSeed =
    (typeof faceSeed === 'string' && faceSeed.trim().length > 0
      ? faceSeed.trim()
      : fallbackName?.trim()) || 'player';
  const dicebearUrl = `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(safeSeed)}&size=${size || 96}`;

  const crestStyle = team ? getClubCrestStyle(team) : null;
  const primaryAccent = crestStyle?.primary || teamColor || '#10b981';
  const secondaryAccent = crestStyle?.secondary || '#0f172a';
  const trimAccent = crestStyle?.trim || primaryAccent;
  const badgeSize = Math.max(18, Math.round(size * 0.32));

  const resolvedPortraitUrl =
    portraitUrl && portraitUrl.trim().length > 0
      ? portraitUrl.trim()
      : typeof fplId === 'number' && Number.isInteger(fplId) && fplId > 0
        ? `/api/avatars/${fplId}?primary=${encodeURIComponent(primaryAccent)}&secondary=${encodeURIComponent(secondaryAccent)}&trim=${encodeURIComponent(trimAccent)}`
        : null;

  const [stage, setStage] = useState<AvatarStage>(resolvedPortraitUrl ? 'portrait' : 'dicebear');

  useEffect(() => {
    setStage(resolvedPortraitUrl ? 'portrait' : 'dicebear');
  }, [resolvedPortraitUrl, safeSeed]);

  const activeSrc = stage === 'portrait' && resolvedPortraitUrl ? resolvedPortraitUrl : dicebearUrl;

  const handleImageError = () => {
    setStage((prev) => {
      if (prev === 'portrait') return 'dicebear';
      return 'monogram';
    });
  };

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl border bg-slate-100 shadow-inner dark:bg-zinc-900/90 ${className}`}
      style={{
        width: size,
        height: size,
        borderColor: `${trimAccent}55`,
        boxShadow: `inset 0 0 22px ${primaryAccent}28`,
      }}
    >
      <div className="relative h-full w-full overflow-hidden rounded-xl">
        {/* Retro scanline/grid backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 35%, ${primaryAccent}44, transparent 70%), repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)`,
          }}
        />

        {/* Club crest palette top accent strip */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 opacity-90"
          style={{
            background: crestStyle
              ? `linear-gradient(90deg, ${crestStyle.primary} 0%, ${crestStyle.secondary} 50%, ${crestStyle.trim} 100%)`
              : primaryAccent,
          }}
        />

        {stage !== 'monogram' ? (
          <img
            src={activeSrc}
            alt={alt}
            width={size}
            height={size}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            onError={handleImageError}
            className="relative z-10 h-full w-full object-contain p-1 [image-rendering:pixelated]"
            style={
              stage === 'dicebear'
                ? { backgroundColor: `${primaryAccent}22` }
                : undefined
            }
          />
        ) : (
          <div
            aria-hidden="true"
            className="relative z-10 flex h-full w-full items-center justify-center font-mono text-xs font-bold uppercase text-slate-700 dark:text-zinc-300"
            style={{ backgroundColor: `${primaryAccent}22` }}
          >
            {(fallbackName || 'FM').slice(0, 2)}
          </div>
        )}

        {/* Subtle inner retro frame bevel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-slate-900/10 dark:ring-white/10"
        />
      </div>

      {/* Optional Mini Custom Club Crest Corner Badge */}
      {showClubBadge && team && (
        <div
          className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 rounded-full bg-white/95 p-0.5 shadow-md ring-1 ring-slate-300/90 dark:bg-zinc-950/90 dark:ring-zinc-700/80"
          aria-hidden="true"
        >
          <GenericTeamCrest team={team} size={badgeSize} />
        </div>
      )}
    </div>
  );
};

export default RegenAvatar;
