import React from 'react';

const PITCH_BANDS = [600, 650, 700, 750, 800, 850] as const;

/**
 * Three-zone architectural stadium backdrop (top sky & curved roof rim,
 * middle stepped tiered stands, bottom mown grass pitch) built with pure
 * CSS gradients and lightweight inline SVG, with full Light & Dark parity.
 */
export function StadiumBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* =====================================================================
          LIGHT MODE — Daytime Matchday Stadium
         ===================================================================== */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          background:
            'linear-gradient(to bottom, #B7D8F2 0%, #CFE6F7 32%, #DDE5EC 34%, #E3EAEF 65%, #CDE5D5 67%, #C0DFCB 100%)',
        }}
      />

      {/* Ambient daytime sunlight glows (slow shimmer, disabled on reduced motion) */}
      <div
        className="stadium-shimmer motion-reduce:animate-none absolute -top-32 right-[-8%] h-[380px] w-[520px] rounded-full blur-3xl dark:hidden"
        style={{
          background:
            'radial-gradient(circle, rgba(254, 249, 195, 0.65) 0%, rgba(186, 230, 253, 0.34) 48%, rgba(255, 255, 255, 0) 76%)',
        }}
      />
      <div
        className="stadium-shimmer-delayed motion-reduce:animate-none absolute -top-28 left-[-8%] h-[340px] w-[460px] rounded-full blur-3xl dark:hidden"
        style={{
          background:
            'radial-gradient(circle, rgba(186, 230, 253, 0.58) 0%, rgba(212, 231, 245, 0.24) 52%, rgba(255, 255, 255, 0) 78%)',
        }}
      />

      {/* Light mode three-zone architectural SVG */}
      <svg
        className="absolute inset-0 h-full w-full opacity-80 sm:opacity-100 dark:hidden"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="sp-light-sky" x1="720" y1="0" x2="720" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9EC9EB" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#CBE3F5" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="sp-light-roof" x1="720" y1="0" x2="720" y2="185" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#64748B" stopOpacity="0.09" />
          </linearGradient>
        </defs>

        {/* Zone 1 (0–300): Sky wash & curved stadium roof rim */}
        <rect x="0" y="0" width="1440" height="300" fill="url(#sp-light-sky)" />
        <path
          d="M0 0 L1440 0 L1440 165 Q720 65 0 165 Z"
          fill="url(#sp-light-roof)"
        />
        <path
          d="M-40 168 Q720 68 1480 168 L1480 186 Q720 88 -40 186 Z"
          fill="#475569"
          fillOpacity="0.22"
        />
        <path
          d="M-40 132 Q720 42 1480 132"
          stroke="#475569"
          strokeOpacity="0.14"
          strokeWidth="1"
        />
        <path
          d="M-40 186 Q720 88 1480 186"
          stroke="#0284C7"
          strokeOpacity="0.26"
          strokeWidth="1.75"
        />

        {/* Zone 2 (300–600): Broad stepped tiered stadium stands */}
        {/* Upper tier */}
        <path
          d="M-40 302 Q720 278 1480 302 L1480 385 Q720 365 -40 385 Z"
          fill="#64748B"
          fillOpacity="0.16"
        />
        <path
          d="M-40 382 Q720 362 1480 382 L1480 394 Q720 374 -40 394 Z"
          fill="#475569"
          fillOpacity="0.22"
        />
        {/* Middle tier */}
        <path
          d="M-40 394 Q720 374 1480 394 L1480 482 Q720 466 -40 482 Z"
          fill="#64748B"
          fillOpacity="0.22"
        />
        <path
          d="M-40 478 Q720 462 1480 478 L1480 490 Q720 474 -40 490 Z"
          fill="#475569"
          fillOpacity="0.24"
        />
        {/* Lower tier */}
        <path
          d="M-40 490 Q720 474 1480 490 L1480 578 Q720 568 -40 578 Z"
          fill="#64748B"
          fillOpacity="0.15"
        />
        {/* Pitchside perimeter band */}
        <path
          d="M-40 578 Q720 568 1480 578 L1480 600 L-40 600 Z"
          fill="#475569"
          fillOpacity="0.22"
        />

        {/* Zone 3 (600–900): Alternating horizontal mown grass bands + pitch cues */}
        {PITCH_BANDS.map((y, index) => (
          <rect
            key={y}
            x="0"
            y={y}
            width="1440"
            height="50"
            fill="#00A846"
            fillOpacity={index % 2 === 0 ? 0.07 : 0.15}
          />
        ))}

        {/* Minimal touchline, halfway line & centre circle */}
        <g stroke="#008F3B" strokeOpacity="0.24" strokeWidth="1.75">
          <line x1="0" y1="601" x2="1440" y2="601" />
          <line x1="720" y1="601" x2="720" y2="900" />
          <circle cx="720" cy="750" r="82" />
        </g>
        <circle cx="720" cy="750" r="3.25" fill="#008F3B" fillOpacity="0.30" />
      </svg>

      {/* =====================================================================
          DARK MODE — Floodlit Night Stadium
         ===================================================================== */}
      <div
        className="hidden dark:block absolute inset-0"
        style={{
          background:
            'linear-gradient(to bottom, #090E17 0%, #0F1A2C 32%, #131B28 34%, #172130 65%, #0C2119 67%, #081913 100%)',
        }}
      />

      {/* Twin ambient stadium floodlight glows (emerald & cyan) */}
      <div
        className="stadium-shimmer motion-reduce:animate-none hidden dark:block absolute -top-36 left-[-8%] h-[400px] w-[520px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 200, 83, 0.36) 0%, rgba(0, 200, 83, 0.09) 48%, rgba(13, 17, 23, 0) 76%)',
        }}
      />
      <div
        className="stadium-shimmer-delayed motion-reduce:animate-none hidden dark:block absolute -top-36 right-[-8%] h-[400px] w-[520px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0, 210, 252, 0.34) 0%, rgba(0, 210, 252, 0.08) 48%, rgba(13, 17, 23, 0) 76%)',
        }}
      />

      {/* Dark mode three-zone architectural SVG (full structural parity) */}
      <svg
        className="hidden dark:block absolute inset-0 h-full w-full opacity-80 sm:opacity-100"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="sp-dark-sky" x1="720" y1="0" x2="720" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#060A10" stopOpacity="0.70" />
            <stop offset="100%" stopColor="#0F1A2C" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="sp-dark-roof" x1="720" y1="0" x2="720" y2="185" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Zone 1 (0–300): Night sky wash & curved dark-slate roof rim */}
        <rect x="0" y="0" width="1440" height="300" fill="url(#sp-dark-sky)" />
        <path
          d="M0 0 L1440 0 L1440 165 Q720 65 0 165 Z"
          fill="url(#sp-dark-roof)"
        />
        <path
          d="M-40 168 Q720 68 1480 168 L1480 186 Q720 88 -40 186 Z"
          fill="#334155"
          fillOpacity="0.44"
        />
        <path
          d="M-40 132 Q720 42 1480 132"
          stroke="#64748B"
          strokeOpacity="0.24"
          strokeWidth="1"
        />
        <path
          d="M-40 186 Q720 88 1480 186"
          stroke="#00D2FC"
          strokeOpacity="0.24"
          strokeWidth="1.75"
        />

        {/* Zone 2 (300–600): Broad stepped dark charcoal/slate stadium tiers */}
        {/* Upper tier */}
        <path
          d="M-40 302 Q720 278 1480 302 L1480 385 Q720 365 -40 385 Z"
          fill="#1E293B"
          fillOpacity="0.45"
        />
        <path
          d="M-40 382 Q720 362 1480 382 L1480 394 Q720 374 -40 394 Z"
          fill="#475569"
          fillOpacity="0.42"
        />
        {/* Middle tier */}
        <path
          d="M-40 394 Q720 374 1480 394 L1480 482 Q720 466 -40 482 Z"
          fill="#1E293B"
          fillOpacity="0.58"
        />
        <path
          d="M-40 478 Q720 462 1480 478 L1480 490 Q720 474 -40 490 Z"
          fill="#475569"
          fillOpacity="0.40"
        />
        {/* Lower tier */}
        <path
          d="M-40 490 Q720 474 1480 490 L1480 578 Q720 568 -40 578 Z"
          fill="#1E293B"
          fillOpacity="0.40"
        />
        {/* Pitchside perimeter band */}
        <path
          d="M-40 578 Q720 568 1480 578 L1480 600 L-40 600 Z"
          fill="#0F172A"
          fillOpacity="0.68"
        />

        {/* Zone 3 (600–900): Alternating dark-emerald mown grass bands + pitch cues */}
        {PITCH_BANDS.map((y, index) => (
          <rect
            key={y}
            x="0"
            y={y}
            width="1440"
            height="50"
            fill="#00C853"
            fillOpacity={index % 2 === 0 ? 0.055 : 0.13}
          />
        ))}

        {/* Minimal touchline, halfway line & centre circle */}
        <g stroke="#00C853" strokeOpacity="0.22" strokeWidth="1.75">
          <line x1="0" y1="601" x2="1440" y2="601" />
          <line x1="720" y1="601" x2="720" y2="900" />
          <circle cx="720" cy="750" r="82" />
        </g>
        <circle cx="720" cy="750" r="3.25" fill="#00C853" fillOpacity="0.30" />
      </svg>
    </div>
  );
}
