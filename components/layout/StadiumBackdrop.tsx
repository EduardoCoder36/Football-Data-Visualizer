import React from 'react';

/**
 * Lightweight CSS/SVG summer-stadium atmosphere in Light mode
 * and floodlit night-stadium atmosphere in Dark mode.
 */
export function StadiumBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* LIGHT MODE: Clear summer's day inside a stadium */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#DFF2FE] via-[#F4FBF8] to-[#E6F5EC] dark:hidden" />

      {/* Warm summer sun glow */}
      <div
        className="absolute -top-32 right-[-10%] h-[420px] w-[520px] rounded-full opacity-75 blur-3xl dark:hidden"
        style={{
          background:
            'radial-gradient(circle, rgba(254, 249, 195, 0.9) 0%, rgba(186, 230, 253, 0.45) 45%, rgba(255,255,255,0) 75%)',
        }}
      />
      <div
        className="absolute -top-24 left-[-8%] h-[360px] w-[460px] rounded-full opacity-60 blur-3xl dark:hidden"
        style={{
          background:
            'radial-gradient(circle, rgba(186, 230, 253, 0.75) 0%, rgba(0, 200, 83, 0.08) 55%, rgba(255,255,255,0) 78%)',
        }}
      />

      {/* Light mode SVG stadium roof arc + subtle horizontal pitch geometry */}
      <svg
        className="absolute inset-0 h-full w-full opacity-90 dark:hidden"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Soft stadium upper bowl / sky canopy arc */}
        <path
          d="M-80 240 Q 720 40 1520 240"
          stroke="#0284C7"
          strokeOpacity="0.10"
          strokeWidth="2"
        />
        <path
          d="M-80 275 Q 720 85 1520 275"
          stroke="#0284C7"
          strokeOpacity="0.06"
          strokeWidth="1.5"
        />

        {/* Subtle sunlit vertical turf mowing stripes near the lower pitch */}
        <g opacity="0.28">
          <rect x="0" y="540" width="144" height="360" fill="#00C853" fillOpacity="0.06" />
          <rect x="288" y="540" width="144" height="360" fill="#00C853" fillOpacity="0.06" />
          <rect x="576" y="540" width="144" height="360" fill="#00C853" fillOpacity="0.06" />
          <rect x="864" y="540" width="144" height="360" fill="#00C853" fillOpacity="0.06" />
          <rect x="1152" y="540" width="144" height="360" fill="#00C853" fillOpacity="0.06" />
        </g>

        {/* Faint horizontal pitch lines */}
        <g stroke="#00A846" strokeOpacity="0.11" strokeWidth="1.5">
          <rect x="120" y="560" width="1200" height="300" rx="4" />
          <line x1="720" y1="560" x2="720" y2="860" />
          <circle cx="720" cy="710" r="88" />
          <circle cx="720" cy="710" r="3" fill="#00A846" fillOpacity="0.18" />
          <rect x="120" y="630" width="120" height="160" />
          <rect x="1200" y="630" width="120" height="160" />
        </g>
      </svg>

      {/* DARK MODE: Floodlit night-stadium (#0D1117 / #161B22) */}
      <div className="hidden dark:block absolute inset-0 bg-gradient-to-b from-brand-black via-[#10161F] to-brand-black" />

      {/* Twin stadium floodlight ambient glows */}
      <div
        className="hidden dark:block absolute -top-36 left-[-10%] h-[420px] w-[520px] rounded-full opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 200, 83, 0.35) 0%, rgba(0, 200, 83, 0.06) 45%, rgba(13,17,23,0) 75%)',
        }}
      />
      <div
        className="hidden dark:block absolute -top-36 right-[-10%] h-[420px] w-[520px] rounded-full opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 210, 252, 0.32) 0%, rgba(0, 210, 252, 0.05) 45%, rgba(13,17,23,0) 75%)',
        }}
      />

      {/* Dark mode SVG stadium floodlight arc + faint pitch geometry */}
      <svg
        className="hidden dark:block absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M-80 240 Q 720 40 1520 240"
          stroke="#00D2FC"
          strokeOpacity="0.09"
          strokeWidth="1.5"
        />
        <g stroke="#00C853" strokeOpacity="0.08" strokeWidth="1.5">
          <rect x="120" y="560" width="1200" height="300" rx="4" />
          <line x1="720" y1="560" x2="720" y2="860" />
          <circle cx="720" cy="710" r="88" />
          <rect x="120" y="630" width="120" height="160" />
          <rect x="1200" y="630" width="120" height="160" />
        </g>
      </svg>
    </div>
  );
}
