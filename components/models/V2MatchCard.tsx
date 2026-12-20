import React, { useEffect, useId, useRef, useState } from 'react';
import GenericTeamCrest from '../analytics/GenericTeamCrest';

export interface V2MatchPrediction {
  id: string;
  match_id: number;
  season?: string | null;
  model_version?: string | null;
  home_team_id?: number | null;
  away_team_id?: number | null;
  home_team: string;
  away_team: string;
  matchday: number;
  utc_date: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  lambda_home?: number | null;
  lambda_away?: number | null;
  rho_param?: number | null;
  tactical_delta: number;
  chaos_rating: number;
  home_floor: number | null;
  home_ceiling: number | null;
  away_floor: number | null;
  away_ceiling: number | null;
  home_form?: number | null;
  away_form?: number | null;
  home_rest_days?: number | null;
  away_rest_days?: number | null;
  home_fatigued?: boolean | null;
  away_fatigued?: boolean | null;
  rest_scope?: string | null;
  rest_mod_home_atk?: number | null;
  rest_mod_away_atk?: number | null;
  home_avail_share?: number | null;
  away_avail_share?: number | null;
  avail_mod_home_atk?: number | null;
  avail_mod_away_atk?: number | null;
  clash_chance_delta?: number | null;
  clash_finish_delta?: number | null;
  clash_territory_delta?: number | null;
  clash_discipline_delta?: number | null;
  is_cold_start?: boolean | null;
  generated_at?: string | null;
}

export interface TeamTacticalProfileV2 {
  id?: string;
  team_id?: number | null;
  team: string;
  season: string;
  matches_played: number | null;
  xg_matches_played?: number | null;
  csv_matches_played?: number | null;
  // 5 contract-verified 0–100 pillars
  idx_attacking_threat: number | null;
  idx_finishing_accuracy: number | null;
  idx_territorial_pressure: number | null;
  idx_defensive_solidity: number | null;
  idx_discipline: number | null;
  // Defensive clash counterparts
  idx_shot_suppression: number | null;
  idx_territory_resistance: number | null;
  // Core model ratings
  dc_attack?: number | null;
  dc_defense?: number | null;
  form_score?: number | null;
  floor: number | null;
  ceiling: number | null;
  chaos_index: number | null;
  archetype?: string | null;
  model_version?: string | null;
}

export interface RecentMatchResult {
  fixtureId: number;
  result: 'W' | 'D' | 'L';
  scoreline: string;
  opponent: string;
  venue: 'H' | 'A';
  kickoff: string;
}

interface V2MatchCardProps {
  match: V2MatchPrediction;
  homeProfile?: TeamTacticalProfileV2 | null;
  awayProfile?: TeamTacticalProfileV2 | null;
  homeRecentResults?: RecentMatchResult[];
  awayRecentResults?: RecentMatchResult[];
  homeKeyAbsences?: string[] | null;
  awayKeyAbsences?: string[] | null;
}

function getPublicStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  const upper = status.toUpperCase();
  if (upper === 'TIMED' || upper === 'SCHEDULED') return null;
  if (upper === 'FINISHED') return 'FT';
  if (upper === 'IN_PLAY' || upper === 'LIVE') return 'LIVE';
  if (upper === 'PAUSED') return 'HT';
  if (upper === 'POSTPONED' || upper === 'CANCELLED' || upper === 'SUSPENDED') return upper;
  return null;
}

function getFormBarLevel(formScore: number): 1 | 2 | 3 | 4 | 5 {
  if (formScore < 35) return 1;
  if (formScore < 45) return 2;
  if (formScore < 55) return 3;
  if (formScore < 65) return 4;
  return 5;
}

const FORM_LEVEL_META: Record<1 | 2 | 3 | 4 | 5, { label: string; activeBar: string }> = {
  1: { label: 'Very Low', activeBar: 'bg-rose-600 dark:bg-rose-400' },
  2: { label: 'Low', activeBar: 'bg-amber-600 dark:bg-amber-400' },
  3: { label: 'Neutral', activeBar: 'bg-slate-600 dark:bg-neutral-300' },
  4: { label: 'Strong', activeBar: 'bg-emerald-600 dark:bg-emerald-400' },
  5: { label: 'Elite', activeBar: 'bg-emerald-700 dark:bg-emerald-300' },
};

const FORM_BAR_HEIGHTS = ['h-1.5', 'h-2', 'h-2.5', 'h-3', 'h-3.5'];

function useTooltipState() {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef(false);

  const isOpen = isHovered || isFocused || isPinned;

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      }
    }

    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  const containerProps = {
    onMouseEnter: () => setIsHovered(true),
    onMouseLeave: () => setIsHovered(false),
  };

  const triggerProps = {
    onPointerDown: () => {
      pointerDownRef.current = true;
    },
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => {
      const fromPointer = pointerDownRef.current;
      pointerDownRef.current = false;
      if (fromPointer) return;
      try {
        if (!e.currentTarget.matches(':focus-visible')) return;
      } catch {
        // Ignore if :focus-visible is unsupported
      }
      setIsFocused(true);
    },
    onBlur: () => {
      pointerDownRef.current = false;
      setIsFocused(false);
    },
    onClick: () => {
      pointerDownRef.current = false;
      if (isPinned) {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      } else {
        setIsPinned(true);
      }
    },
  };

  return { isOpen, containerRef, containerProps, triggerProps };
}

function UnderlyingFormBars({
  formScore,
  teamName,
  align,
}: {
  formScore: number;
  teamName: string;
  align: 'left' | 'right';
}) {
  const { isOpen, containerRef, containerProps, triggerProps } = useTooltipState();
  const tooltipId = useId();

  const level = getFormBarLevel(formScore);
  const meta = FORM_LEVEL_META[level];

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center gap-1.5"
      {...containerProps}
    >
      <div
        className="inline-flex items-end gap-[2px] h-3.5"
        role="img"
        aria-label={`${teamName} underlying form: ${meta.label} (${level} of 5)`}
      >
        {FORM_BAR_HEIGHTS.map((heightClass, idx) => {
          const active = idx < level;
          return (
            <span
              key={idx}
              className={`w-[3px] rounded-[1px] transition-colors ${heightClass} ${
                active ? meta.activeBar : 'bg-slate-200 dark:bg-neutral-700'
              }`}
            />
          );
        })}
      </div>

      <button
        type="button"
        {...triggerProps}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={`What ${teamName}'s underlying form bars mean`}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-[10px] font-bold leading-none text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-white"
      >
        i
      </button>

      {isOpen && (
        <div
          className={`absolute top-full z-40 pt-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div
            id={tooltipId}
            role="tooltip"
            className="w-56 max-w-[calc(100vw-3rem)] rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-[11px] leading-snug text-slate-700 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <span className="block font-semibold text-slate-900 dark:text-white">
              Underlying Form: {meta.label}
            </span>
            <span className="mt-0.5 block">
              Measures the quality of chances created versus conceded in recent league games, regardless of match results.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function KeyPlayerOutBadge({ absences }: { absences?: string[] | null }) {
  if (!absences || absences.length === 0) return null;

  const label =
    absences.length === 1 ? `Key Player Out: ${absences[0]}` : `Key Players Out (${absences.length})`;

  return (
    <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-800 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-500/40">
      {label}
    </span>
  );
}

function ResultPill({
  item,
  align,
}: {
  item: RecentMatchResult;
  align: 'left' | 'right';
}) {
  const { isOpen, containerRef, containerProps, triggerProps } = useTooltipState();
  const tooltipId = useId();

  const pillStyles: Record<'W' | 'D' | 'L', string> = {
    W: 'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200/80 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30',
    D: 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200/80 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30',
    L: 'border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200/80 dark:border-rose-500/40 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30',
  };

  const description = `${item.result} ${item.scoreline} vs ${item.opponent} (${item.venue})`;

  return (
    <div
      ref={containerRef}
      className="relative inline-flex"
      {...containerProps}
    >
      <button
        type="button"
        {...triggerProps}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={description}
        className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day ${pillStyles[item.result]}`}
      >
        {item.result}
      </button>

      {isOpen && (
        <div
          className={`absolute bottom-full z-40 pb-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div
            id={tooltipId}
            role="tooltip"
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          >
            {description}
          </div>
        </div>
      )}
    </div>
  );
}

function RecentFormStrip({
  teamName,
  results,
  dotColor,
}: {
  teamName: string;
  results: RecentMatchResult[];
  dotColor: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 shadow-sm shadow-slate-900/[0.02] dark:border-neutral-800/80 dark:bg-neutral-900/50 dark:shadow-none">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-neutral-200">
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          {teamName}
        </span>
        {results.length > 0 && (
          <span className="text-[10px] text-slate-500 dark:text-neutral-400">
            Oldest → Latest
          </span>
        )}
      </div>

      {results.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {results.map((item, idx) => (
            <ResultPill
              key={item.fixtureId}
              item={item}
              align={idx >= results.length - 2 && results.length >= 4 ? 'right' : 'left'}
            />
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-neutral-400">
          No prior PL matches yet
        </p>
      )}
    </div>
  );
}

function FootballSlot({ active, team }: { active: boolean; team: 'home' | 'away' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`w-3.5 h-3.5 transition-all duration-300 ${
        active
          ? team === 'home'
            ? 'text-emerald-600 fill-emerald-500/25 dark:text-emerald-400 dark:fill-emerald-400/25 dark:drop-shadow-[0_0_6px_rgba(52,211,153,0.7)] scale-110'
            : 'text-sky-600 fill-sky-500/25 dark:text-sky-400 dark:fill-sky-400/25 dark:drop-shadow-[0_0_6px_rgba(56,189,248,0.7)] scale-110'
          : 'text-slate-300 opacity-60 dark:text-zinc-700 dark:opacity-25'
      }`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <polygon
        points="12,7 16,10 14.5,15 9.5,15 8,10"
        fill="currentColor"
        fillOpacity={active ? 0.35 : 0.15}
      />
      <line x1="12" y1="7" x2="12" y2="2" />
      <line x1="16" y1="10" x2="20.5" y2="7.5" />
      <line x1="14.5" y1="15" x2="18.2" y2="19.5" />
      <line x1="9.5" y1="15" x2="5.8" y2="19.5" />
      <line x1="8" y1="10" x2="3.5" y2="7.5" />
    </svg>
  );
}

function MomentumMeter({
  netDelta,
  homeTeam,
  awayTeam,
  pillarName,
}: {
  netDelta: number;
  homeTeam: string;
  awayTeam: string;
  pillarName: string;
}) {
  const absDelta = Math.abs(netDelta);
  let intensity = 0;
  if (absDelta < 5) {
    intensity = 0;
  } else if (absDelta < 15) {
    intensity = 1;
  } else if (absDelta < 25) {
    intensity = 2;
  } else if (absDelta < 35) {
    intensity = 3;
  } else if (absDelta < 50) {
    intensity = 4;
  } else {
    intensity = 5;
  }

  const edge: 'home' | 'away' | 'neutral' =
    intensity === 0 || netDelta === 0 ? 'neutral' : netDelta > 0 ? 'home' : 'away';

  const homeSlots = [0, 1, 2, 3, 4].map((i) => {
    const isActive = edge === 'home' && 4 - i < intensity;
    return <FootballSlot key={`home-${i}`} active={isActive} team="home" />;
  });

  const awaySlots = [0, 1, 2, 3, 4].map((i) => {
    const isActive = edge === 'away' && i < intensity;
    return <FootballSlot key={`away-${i}`} active={isActive} team="away" />;
  });

  const edgeLabel =
    edge === 'neutral'
      ? 'Balanced'
      : `${edge === 'home' ? homeTeam : awayTeam} advantage (${intensity}/5)`;

  return (
    <div
      className="flex items-center"
      role="meter"
      aria-label={`${pillarName}: ${edgeLabel}`}
      aria-valuenow={netDelta}
    >
      <div className="flex items-center gap-1.5">{homeSlots}</div>
      <div className="h-4 w-[2px] bg-slate-300 dark:bg-zinc-700 rounded-full mx-1.5" />
      <div className="flex items-center gap-1.5">{awaySlots}</div>
    </div>
  );
}

const TEAM_META: Record<string, { id: number; tla: string }> = {
  Arsenal: { id: 57, tla: 'ARS' },
  'Arsenal FC': { id: 57, tla: 'ARS' },
  'Aston Villa': { id: 58, tla: 'AVL' },
  'Aston Villa FC': { id: 58, tla: 'AVL' },
  Bournemouth: { id: 1044, tla: 'BOU' },
  'AFC Bournemouth': { id: 1044, tla: 'BOU' },
  Brentford: { id: 402, tla: 'BRE' },
  'Brentford FC': { id: 402, tla: 'BRE' },
  Brighton: { id: 397, tla: 'BHA' },
  'Brighton & Hove Albion': { id: 397, tla: 'BHA' },
  'Brighton & Hove Albion FC': { id: 397, tla: 'BHA' },
  'Brighton and Hove Albion': { id: 397, tla: 'BHA' },
  'Brighton Hove': { id: 397, tla: 'BHA' },
  Burnley: { id: 328, tla: 'BUR' },
  'Burnley FC': { id: 328, tla: 'BUR' },
  Chelsea: { id: 61, tla: 'CHE' },
  'Chelsea FC': { id: 61, tla: 'CHE' },
  Coventry: { id: 1076, tla: 'COV' },
  'Coventry City': { id: 1076, tla: 'COV' },
  'Coventry City FC': { id: 1076, tla: 'COV' },
  'Crystal Palace': { id: 354, tla: 'CRY' },
  'Crystal Palace FC': { id: 354, tla: 'CRY' },
  Everton: { id: 62, tla: 'EVE' },
  'Everton FC': { id: 62, tla: 'EVE' },
  Fulham: { id: 63, tla: 'FUL' },
  'Fulham FC': { id: 63, tla: 'FUL' },
  Hull: { id: 322, tla: 'HUL' },
  'Hull City': { id: 322, tla: 'HUL' },
  'Hull City AFC': { id: 322, tla: 'HUL' },
  Ipswich: { id: 349, tla: 'IPS' },
  'Ipswich Town': { id: 349, tla: 'IPS' },
  'Ipswich Town FC': { id: 349, tla: 'IPS' },
  Leeds: { id: 341, tla: 'LEE' },
  'Leeds United': { id: 341, tla: 'LEE' },
  'Leeds United FC': { id: 341, tla: 'LEE' },
  Leicester: { id: 338, tla: 'LEI' },
  'Leicester City': { id: 338, tla: 'LEI' },
  Liverpool: { id: 64, tla: 'LIV' },
  'Liverpool FC': { id: 64, tla: 'LIV' },
  'Man City': { id: 65, tla: 'MCI' },
  'Manchester City': { id: 65, tla: 'MCI' },
  'Manchester City FC': { id: 65, tla: 'MCI' },
  'Man United': { id: 66, tla: 'MUN' },
  'Man Utd': { id: 66, tla: 'MUN' },
  'Manchester Utd': { id: 66, tla: 'MUN' },
  'Manchester United': { id: 66, tla: 'MUN' },
  'Manchester United FC': { id: 66, tla: 'MUN' },
  Newcastle: { id: 67, tla: 'NEW' },
  'Newcastle United': { id: 67, tla: 'NEW' },
  'Newcastle United FC': { id: 67, tla: 'NEW' },
  Nottingham: { id: 351, tla: 'NFO' },
  "Nott'm Forest": { id: 351, tla: 'NFO' },
  'Nottingham Forest': { id: 351, tla: 'NFO' },
  'Nottingham Forest FC': { id: 351, tla: 'NFO' },
  Southampton: { id: 340, tla: 'SOU' },
  'Southampton FC': { id: 340, tla: 'SOU' },
  Sunderland: { id: 71, tla: 'SUN' },
  'Sunderland AFC': { id: 71, tla: 'SUN' },
  Tottenham: { id: 73, tla: 'TOT' },
  'Tottenham Hotspur': { id: 73, tla: 'TOT' },
  'Tottenham Hotspur FC': { id: 73, tla: 'TOT' },
  Spurs: { id: 73, tla: 'TOT' },
  'West Ham': { id: 563, tla: 'WHU' },
  'West Ham United': { id: 563, tla: 'WHU' },
  'West Ham United FC': { id: 563, tla: 'WHU' },
  Wolves: { id: 76, tla: 'WOL' },
  Wolverhampton: { id: 76, tla: 'WOL' },
  'Wolverhampton Wanderers': { id: 76, tla: 'WOL' },
};

function getTeamInfo(teamName: string, teamId?: number | null): { id: number; name: string; tla: string } {
  const meta = TEAM_META[teamName] || TEAM_META[teamName.trim()];
  if (meta) {
    return {
      id: teamId ?? meta.id,
      name: teamName,
      tla: meta.tla,
    };
  }
  let hash = 0;
  for (let i = 0; i < teamName.length; i++) {
    hash = (hash << 5) - hash + teamName.charCodeAt(i);
    hash |= 0;
  }
  const clean = teamName.replace(/[^a-zA-Z]/g, '');
  return {
    id: teamId ?? (Math.abs(hash) || 999),
    name: teamName,
    tla: clean.slice(0, 3).toUpperCase() || 'FC',
  };
}

function getTacticalAdvantageBadge(
  tacticalDelta: number,
  homeTeam: string,
  awayTeam: string,
  homeId?: number | null,
  awayId?: number | null
) {
  const homeInfo = getTeamInfo(homeTeam, homeId);
  const awayInfo = getTeamInfo(awayTeam, awayId);

  if (tacticalDelta >= 15) {
    return {
      label: `Strong ${homeTeam} Edge`,
      textColor: 'text-emerald-700 dark:text-emerald-400',
      icon: (
        <div
          className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 rounded-full overflow-hidden flex items-center justify-center relative border border-emerald-500/60 bg-emerald-50 shadow-sm dark:border-emerald-500/50 dark:bg-neutral-950 dark:shadow-[0_0_12px_rgba(16,185,129,0.4)]"
          aria-hidden="true"
        >
          <GenericTeamCrest team={homeInfo} size={36} />
        </div>
      ),
    };
  }

  if (tacticalDelta >= 5) {
    return {
      label: `Slight ${homeTeam} Edge`,
      textColor: 'text-emerald-700 dark:text-emerald-400',
      icon: (
        <div
          className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 rounded-full overflow-hidden flex relative border border-emerald-500/45 bg-slate-100 shadow-sm dark:border-emerald-500/35 dark:bg-neutral-950/90 dark:shadow-[0_0_8px_rgba(16,185,129,0.2)]"
          aria-hidden="true"
        >
          <div className="w-1/2 h-full overflow-hidden relative">
            <div className="absolute left-0 top-0">
              <GenericTeamCrest team={homeInfo} size={36} />
            </div>
          </div>
          <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-emerald-500/50 z-10 -translate-x-1/2" />
          <div className="w-1/2 h-full bg-slate-200/80 dark:bg-zinc-950/80 relative" />
        </div>
      ),
    };
  }

  if (tacticalDelta <= -15) {
    return {
      label: `Strong ${awayTeam} Edge`,
      textColor: 'text-sky-700 dark:text-sky-400',
      icon: (
        <div
          className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 rounded-full overflow-hidden flex items-center justify-center relative border border-sky-500/60 bg-sky-50 shadow-sm dark:border-sky-500/50 dark:bg-neutral-950 dark:shadow-[0_0_12px_rgba(14,165,233,0.4)]"
          aria-hidden="true"
        >
          <GenericTeamCrest team={awayInfo} size={36} />
        </div>
      ),
    };
  }

  if (tacticalDelta <= -5) {
    return {
      label: `Slight ${awayTeam} Edge`,
      textColor: 'text-sky-700 dark:text-sky-400',
      icon: (
        <div
          className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 rounded-full overflow-hidden flex relative border border-sky-500/45 bg-slate-100 shadow-sm dark:border-sky-500/35 dark:bg-neutral-950/90 dark:shadow-[0_0_8px_rgba(14,165,233,0.2)]"
          aria-hidden="true"
        >
          <div className="w-1/2 h-full bg-slate-200/80 dark:bg-zinc-950/80 relative" />
          <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-sky-500/50 z-10 -translate-x-1/2" />
          <div className="w-1/2 h-full overflow-hidden relative">
            <div className="absolute right-0 top-0">
              <GenericTeamCrest team={awayInfo} size={36} />
            </div>
          </div>
        </div>
      ),
    };
  }

  return {
    label: 'Tactical Parity',
    textColor: 'text-slate-700 dark:text-zinc-300',
    icon: (
      <div
        className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 rounded-full overflow-hidden flex relative border border-slate-300 bg-slate-100 shadow-sm dark:border-zinc-700 dark:bg-neutral-950 dark:shadow-[0_0_6px_rgba(113,113,122,0.2)]"
        aria-hidden="true"
      >
        <div className="w-1/2 h-full overflow-hidden relative">
          <div className="absolute left-0 top-0">
            <GenericTeamCrest team={homeInfo} size={36} />
          </div>
        </div>
        <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-slate-400 dark:bg-zinc-600 z-10 -translate-x-1/2" />
        <div className="w-1/2 h-full overflow-hidden relative">
          <div className="absolute right-0 top-0">
            <GenericTeamCrest team={awayInfo} size={36} />
          </div>
        </div>
      </div>
    ),
  };
}

function computeClashDelta(
  directDelta: number | null | undefined,
  homeAtk: number | null | undefined,
  awayDef: number | null | undefined,
  awayAtk: number | null | undefined,
  homeDef: number | null | undefined
): number | null {
  if (directDelta !== null && directDelta !== undefined && Number.isFinite(Number(directDelta))) {
    return Number(directDelta);
  }
  if (
    homeAtk !== null && homeAtk !== undefined &&
    awayDef !== null && awayDef !== undefined &&
    awayAtk !== null && awayAtk !== undefined &&
    homeDef !== null && homeDef !== undefined
  ) {
    return Number(((homeAtk - awayDef) - (awayAtk - homeDef)).toFixed(1));
  }
  return null;
}

export default function V2MatchCard({
  match,
  homeProfile,
  awayProfile,
  homeRecentResults = [],
  awayRecentResults = [],
  homeKeyAbsences = null,
  awayKeyAbsences = null,
}: V2MatchCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const rawDate = match.utc_date ? new Date(match.utc_date) : null;
  const formattedDate =
    rawDate && !isNaN(rawDate.getTime())
      ? rawDate.toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'UTC',
        }) + ' UTC'
      : 'TBD';

  const pHomeV2 = Math.round(match.prob_home * 100);
  const pDrawV2 = Math.round(match.prob_draw * 100);
  const pAwayV2 = Math.round(match.prob_away * 100);

  const maxPV2 = Math.max(match.prob_home, match.prob_draw, match.prob_away);
  const v2FavoredCode =
    maxPV2 === match.prob_home ? 'H' : maxPV2 === match.prob_away ? 'A' : 'D';

  const isFinished = match.status === 'FINISHED' && match.home_score !== null && match.away_score !== null;
  let actualResult: 'H' | 'D' | 'A' | null = null;
  let outcomeBadge: { label: string; style: string } | null = null;

  if (isFinished && match.home_score !== null && match.away_score !== null) {
    if (match.home_score > match.away_score) actualResult = 'H';
    else if (match.home_score === match.away_score) actualResult = 'D';
    else actualResult = 'A';

    const isDirectHit = v2FavoredCode === actualResult;
    const isDoubleChanceHit =
      !isDirectHit &&
      ((v2FavoredCode === 'H' && actualResult === 'D') ||
        (v2FavoredCode === 'A' && actualResult === 'D') ||
        (v2FavoredCode === 'D' && (actualResult === 'H' || actualResult === 'A')));

    if (isDirectHit) {
      outcomeBadge = {
        label: '✓ Top Pick Hit',
        style:
          'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/40',
      };
    } else if (isDoubleChanceHit) {
      outcomeBadge = {
        label: '½ Double Chance Hit',
        style:
          'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/40',
      };
    } else {
      outcomeBadge = {
        label: '✗ Miss',
        style:
          'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/40',
      };
    }
  }

  // 4 Redesigned Directional Clash Tug-of-War Rows (Spec 010 Free Data Contract)
  const chanceDelta = computeClashDelta(
    match.clash_chance_delta,
    homeProfile?.idx_attacking_threat,
    awayProfile?.idx_defensive_solidity,
    awayProfile?.idx_attacking_threat,
    homeProfile?.idx_defensive_solidity
  );

  const finishDelta = computeClashDelta(
    match.clash_finish_delta,
    homeProfile?.idx_finishing_accuracy,
    awayProfile?.idx_shot_suppression,
    awayProfile?.idx_finishing_accuracy,
    homeProfile?.idx_shot_suppression
  );

  const territoryDelta = computeClashDelta(
    match.clash_territory_delta,
    homeProfile?.idx_territorial_pressure,
    awayProfile?.idx_territory_resistance,
    awayProfile?.idx_territorial_pressure,
    homeProfile?.idx_territory_resistance
  );

  const disciplineDelta =
    match.clash_discipline_delta !== null && match.clash_discipline_delta !== undefined
      ? Number(match.clash_discipline_delta)
      : homeProfile?.idx_discipline !== null &&
          homeProfile?.idx_discipline !== undefined &&
          awayProfile?.idx_discipline !== null &&
          awayProfile?.idx_discipline !== undefined
        ? Number((homeProfile.idx_discipline - awayProfile.idx_discipline).toFixed(1))
        : null;

  const pillars = [
    {
      name: 'Chance Creation vs Defensive Solidity',
      netDelta: chanceDelta,
      dotColor: 'bg-emerald-500 dark:bg-emerald-400',
    },
    {
      name: 'Finishing Accuracy vs Shot Suppression',
      netDelta: finishDelta,
      dotColor: 'bg-sky-500 dark:bg-sky-400',
    },
    {
      name: 'Territorial Pressure vs Box Resistance',
      netDelta: territoryDelta,
      dotColor: 'bg-amber-500 dark:bg-amber-400',
    },
    {
      name: 'Match Discipline Edge',
      netDelta: disciplineDelta,
      dotColor: 'bg-violet-500 dark:bg-violet-400',
    },
  ];

  const tacticalBadge = getTacticalAdvantageBadge(
    match.tactical_delta,
    match.home_team,
    match.away_team,
    match.home_team_id,
    match.away_team_id
  );

  const homeForm = match.home_form ?? homeProfile?.form_score ?? null;
  const awayForm = match.away_form ?? awayProfile?.form_score ?? null;

  const homeShortRest =
    match.home_rest_days !== null &&
    match.home_rest_days !== undefined &&
    (match.home_fatigued || Number(match.home_rest_days) < 5.0);
  const awayShortRest =
    match.away_rest_days !== null &&
    match.away_rest_days !== undefined &&
    (match.away_fatigued || Number(match.away_rest_days) < 5.0);

  const statusLabel = getPublicStatusLabel(match.status);

  return (
    <div className="group relative rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md transition-all duration-300 hover:border-slate-400/80 hover:bg-white hover:shadow-md hover:shadow-slate-900/[0.08] dark:border-neutral-800/80 dark:bg-neutral-900/60 dark:shadow-lg dark:hover:border-neutral-700 dark:hover:bg-neutral-900/90 dark:hover:shadow-xl dark:hover:shadow-black/40 flex flex-col justify-between">
      {/* Top Bar: Kickoff, Tactical Badge & Outcome */}
      <div className="rounded-t-2xl p-4 sm:p-5 border-b border-slate-200/80 bg-slate-50/80 dark:border-neutral-800/50 dark:bg-neutral-950/40">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-neutral-400">
            <span className="font-mono text-[11px] tracking-wider">
              {formattedDate}
            </span>
            <span className="text-slate-300 dark:text-neutral-700">•</span>
            <span className="font-semibold text-slate-800 dark:text-neutral-300">
              GW {match.matchday}
            </span>
            {match.is_cold_start && (
              <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                Early Season
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 min-w-[36px] min-h-[36px] flex-shrink-0 flex items-center justify-center">
                {tacticalBadge.icon}
              </div>
              <div className="flex flex-col text-left justify-center leading-tight">
                <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-500 dark:text-zinc-400">
                  TACTICAL MATCHUP
                </span>
                <span className={`text-xs font-medium ${tacticalBadge.textColor}`}>
                  {tacticalBadge.label}
                </span>
              </div>
            </div>

            {outcomeBadge && (
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${outcomeBadge.style}`}
              >
                {outcomeBadge.label}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Card Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
        {/* Teams, Score / VS, Underlying Form, Rest & Key Absence Slot */}
        <div className="grid grid-cols-12 items-start gap-2 mb-6">
          {/* Home Team */}
          <div className="col-span-5 text-left">
            <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              {match.home_team}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
              {homeForm !== null && (
                <UnderlyingFormBars
                  formScore={Number(homeForm)}
                  teamName={match.home_team}
                  align="left"
                />
              )}
              {homeShortRest && (
                <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40">
                  Short Rest
                </span>
              )}
              <KeyPlayerOutBadge absences={homeKeyAbsences} />
            </div>
          </div>

          {/* Center: Score or VS Badge */}
          <div className="col-span-2 text-center flex flex-col items-center justify-center pt-0.5">
            {isFinished ? (
              <div className="inline-flex items-center justify-center rounded-xl bg-slate-100 border border-slate-200 px-3 py-1 text-lg sm:text-xl font-black text-slate-900 tracking-wider shadow-inner dark:bg-neutral-950/80 dark:border-neutral-800 dark:text-white">
                <span>{match.home_score}</span>
                <span className="mx-1.5 text-slate-400 dark:text-neutral-600">:</span>
                <span>{match.away_score}</span>
              </div>
            ) : (
              <div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 border border-slate-300/80 text-xs font-bold text-slate-600 font-mono dark:bg-neutral-800/80 dark:border-neutral-700/80 dark:text-neutral-400">
                VS
              </div>
            )}
            {statusLabel && (
              <span
                className={`mt-1 text-[10px] uppercase font-semibold tracking-wider ${
                  statusLabel === 'LIVE'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-neutral-400'
                }`}
              >
                {statusLabel}
              </span>
            )}
          </div>

          {/* Away Team */}
          <div className="col-span-5 text-right">
            <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              {match.away_team}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 text-[11px]">
              <KeyPlayerOutBadge absences={awayKeyAbsences} />
              {awayShortRest && (
                <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40">
                  Short Rest
                </span>
              )}
              {awayForm !== null && (
                <UnderlyingFormBars
                  formScore={Number(awayForm)}
                  teamName={match.away_team}
                  align="right"
                />
              )}
            </div>
          </div>
        </div>

        {/* Probability Bars (Dixon-Coles V2) */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs font-semibold mb-1.5 text-slate-700 dark:text-neutral-300">
            <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span>{pHomeV2}%</span>
              <span className="text-slate-500 dark:text-neutral-400 font-normal hidden sm:inline">Home</span>
            </div>
            <div className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
              <span>{pDrawV2}%</span>
              <span className="text-slate-500 dark:text-neutral-400 font-normal hidden sm:inline">Draw</span>
            </div>
            <div className="flex items-center gap-1 text-sky-700 dark:text-sky-400">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500 dark:bg-sky-400" />
              <span>{pAwayV2}%</span>
              <span className="text-slate-500 dark:text-neutral-400 font-normal hidden sm:inline">Away</span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-neutral-800 flex shadow-inner">
            <div
              style={{ width: `${pHomeV2}%` }}
              className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
              title={`Home Win: ${pHomeV2}%`}
            />
            <div
              style={{ width: `${pDrawV2}%` }}
              className="h-full bg-gradient-to-r from-amber-500 to-amber-400 dark:from-amber-600 dark:to-amber-400 transition-all duration-500"
              title={`Draw: ${pDrawV2}%`}
            />
            <div
              style={{ width: `${pAwayV2}%` }}
              className="h-full bg-gradient-to-r from-sky-600 to-sky-400 transition-all duration-500"
              title={`Away Win: ${pAwayV2}%`}
            />
          </div>
        </div>

        {/* Footer Toggle Inspector Button */}
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="mt-2 inline-flex w-full items-center justify-between rounded-xl bg-slate-100/90 hover:bg-slate-200/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors border border-slate-200/90 dark:bg-neutral-800/40 dark:hover:bg-neutral-800/80 dark:text-neutral-300 dark:border-neutral-800"
        >
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true">📊</span>
            <span>{isExpanded ? 'Hide Matchup & Form' : 'Matchup & Form'}</span>
          </span>
          <span className="text-slate-500 dark:text-neutral-400 transition-transform duration-200" aria-hidden="true">
            {isExpanded ? '▲' : '▼'}
          </span>
        </button>
      </div>

      {/* Expandable Matchup & Form Panel */}
      {isExpanded && (
        <div className="rounded-b-2xl border-t border-slate-200/90 bg-slate-50/90 p-5 sm:p-6 transition-all duration-300 dark:border-neutral-800 dark:bg-neutral-950/80">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-neutral-300">
                Directional Tactical Clash Breakdown
              </h4>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                {match.home_team}
              </span>
              <span className="text-slate-400 dark:text-neutral-600 font-mono text-[10px]">vs</span>
              <span className="text-sky-700 dark:text-sky-400 font-semibold flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500 dark:bg-sky-400" />
                {match.away_team}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            {pillars.map((pillar) => (
              <div
                key={pillar.name}
                className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shadow-sm shadow-slate-900/[0.02] dark:border-neutral-800/80 dark:bg-neutral-900/50 dark:shadow-none"
              >
                <span className="font-semibold text-slate-800 dark:text-neutral-200 flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${pillar.dotColor}`} />
                  {pillar.name}
                </span>

                <div className="flex items-center justify-end gap-3">
                  {pillar.netDelta !== null ? (
                    <MomentumMeter
                      netDelta={pillar.netDelta}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      pillarName={pillar.name}
                    />
                  ) : (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                      Pending data
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Last 5 Premier League Games */}
          <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-neutral-800/60">
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-neutral-300">
              Last 5 Premier League Games
            </h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <RecentFormStrip
                teamName={match.home_team}
                results={homeRecentResults}
                dotColor="bg-emerald-500 dark:bg-emerald-400"
              />
              <RecentFormStrip
                teamName={match.away_team}
                results={awayRecentResults}
                dotColor="bg-sky-500 dark:bg-sky-400"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
