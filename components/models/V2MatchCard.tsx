import React, { useState } from 'react';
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

interface V2MatchCardProps {
  match: V2MatchPrediction;
  homeProfile?: TeamTacticalProfileV2 | null;
  awayProfile?: TeamTacticalProfileV2 | null;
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
  const homeFloor = match.home_floor ?? homeProfile?.floor ?? null;
  const homeCeil = match.home_ceiling ?? homeProfile?.ceiling ?? null;
  const awayFloor = match.away_floor ?? awayProfile?.floor ?? null;
  const awayCeil = match.away_ceiling ?? awayProfile?.ceiling ?? null;

  const restLabel = match.rest_scope === 'PL_ONLY' ? 'PL' : 'PL/CL';
  const homeShortRest =
    match.home_rest_days !== null &&
    match.home_rest_days !== undefined &&
    (match.home_fatigued || Number(match.home_rest_days) < 5.0);
  const awayShortRest =
    match.away_rest_days !== null &&
    match.away_rest_days !== undefined &&
    (match.away_fatigued || Number(match.away_rest_days) < 5.0);

  const homeLowAvail =
    match.home_avail_share !== null &&
    match.home_avail_share !== undefined &&
    Number(match.home_avail_share) < 0.85;
  const awayLowAvail =
    match.away_avail_share !== null &&
    match.away_avail_share !== undefined &&
    Number(match.away_avail_share) < 0.85;

  const hasProjXg =
    match.lambda_home !== null &&
    match.lambda_home !== undefined &&
    match.lambda_away !== null &&
    match.lambda_away !== undefined;

  return (
    <div className="group relative rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md transition-all duration-300 hover:border-slate-400/80 hover:bg-white hover:shadow-md hover:shadow-slate-900/[0.08] dark:border-neutral-800/80 dark:bg-neutral-900/60 dark:shadow-lg dark:hover:border-neutral-700 dark:hover:bg-neutral-900/90 dark:hover:shadow-xl dark:hover:shadow-black/40 overflow-hidden flex flex-col justify-between">
      {/* Top Bar: Kickoff, Tactical Badge & Outcome */}
      <div className="p-4 sm:p-5 border-b border-slate-200/80 bg-slate-50/80 dark:border-neutral-800/50 dark:bg-neutral-950/40">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-neutral-400">
            <span className="font-mono text-[11px] tracking-wider">
              {formattedDate}
            </span>
            <span className="text-slate-300 dark:text-neutral-700">•</span>
            <span className="font-semibold text-slate-800 dark:text-neutral-300">
              GW {match.matchday}
            </span>
            {hasProjXg && (
              <>
                <span className="text-slate-300 dark:text-neutral-700">•</span>
                <span className="inline-flex items-center rounded-md border border-slate-300/80 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">
                  Proj xG {Number(match.lambda_home).toFixed(2)}–{Number(match.lambda_away).toFixed(2)}
                </span>
              </>
            )}
            {match.is_cold_start && (
              <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300">
                Early Season Prior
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
        {/* Teams, Score / VS, Form, Floor-Ceil, Rest & Availability Badges */}
        <div className="grid grid-cols-12 items-start gap-2 mb-6">
          {/* Home Team */}
          <div className="col-span-5 text-left">
            <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              {match.home_team}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              {homeFloor !== null && homeCeil !== null && (
                <span className="font-mono text-slate-600 dark:text-neutral-400">
                  Floor {Number(homeFloor).toFixed(0)} – Ceil {Number(homeCeil).toFixed(0)}
                </span>
              )}
              {homeForm !== null && (
                <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700 border border-slate-200 dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-700">
                  Form {Number(homeForm).toFixed(0)}
                </span>
              )}
              {homeShortRest && (
                <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40">
                  Short Rest ({restLabel}): {Number(match.home_rest_days).toFixed(1)}d
                </span>
              )}
              {homeLowAvail && (
                <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 font-mono font-semibold text-rose-800 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-500/40">
                  Squad Avail: {Math.round(Number(match.home_avail_share) * 100)}%
                </span>
              )}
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
            <span className="mt-1 text-[10px] uppercase font-semibold text-slate-500 dark:text-neutral-400 tracking-wider">
              {match.status}
            </span>
          </div>

          {/* Away Team */}
          <div className="col-span-5 text-right">
            <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              {match.away_team}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5 text-[11px]">
              {awayFloor !== null && awayCeil !== null && (
                <span className="font-mono text-slate-600 dark:text-neutral-400">
                  Floor {Number(awayFloor).toFixed(0)} – Ceil {Number(awayCeil).toFixed(0)}
                </span>
              )}
              {awayForm !== null && (
                <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700 border border-slate-200 dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-700">
                  Form {Number(awayForm).toFixed(0)}
                </span>
              )}
              {awayShortRest && (
                <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40">
                  Short Rest ({restLabel}): {Number(match.away_rest_days).toFixed(1)}d
                </span>
              )}
              {awayLowAvail && (
                <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 font-mono font-semibold text-rose-800 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-500/40">
                  Squad Avail: {Math.round(Number(match.away_avail_share) * 100)}%
                </span>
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
          className="mt-2 inline-flex w-full items-center justify-between rounded-xl bg-slate-100/90 hover:bg-slate-200/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors border border-slate-200/90 dark:bg-neutral-800/40 dark:hover:bg-neutral-800/80 dark:text-neutral-300 dark:border-neutral-800"
        >
          <span className="flex items-center gap-1.5">
            <span>📊</span>
            <span>{isExpanded ? 'Hide Tactical Clash Inspector' : 'Inspect 4-Row Clash Breakdown'}</span>
          </span>
          <span className="text-slate-500 dark:text-neutral-400 transition-transform duration-200">
            {isExpanded ? '▲' : '▼'}
          </span>
        </button>
      </div>

      {/* Expandable Tactical Breakdown Inspector */}
      {isExpanded && (
        <div className="border-t border-slate-200/90 bg-slate-50/90 p-5 sm:p-6 transition-all duration-300 dark:border-neutral-800 dark:bg-neutral-950/80">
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

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-[11px] text-slate-600 dark:border-neutral-800/60 dark:text-neutral-400">
            <span>
              Model: <code className="font-mono text-slate-800 dark:text-neutral-200">{match.model_version || 'v2.2-dc-free'}</code>
              {' '}• Rest Scope: <strong className="text-slate-700 dark:text-neutral-300">{restLabel}</strong>
            </span>
            <div className="font-mono">
              Chaos Rating: <span className="text-slate-900 dark:text-neutral-200 font-semibold">{Number(match.chaos_rating).toFixed(1)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
