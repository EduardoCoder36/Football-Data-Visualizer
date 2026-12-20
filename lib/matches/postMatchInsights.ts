import { MatchTelemetryData } from '@/lib/queries/matches';

export type InsightTone = 'positive' | 'negative' | 'warning' | 'info' | 'neutral';

export interface InsightCardData {
  id: 'scoreline-lie' | 'chance-quality' | 'keeper-impact' | 'shock-factor';
  title: string;
  verdict: string;
  detail: string;
  supportLine: string;
  tone: InsightTone;
  hasData: boolean;
}

export interface ShotFunnelStage {
  stage: string;
  shortStage: string;
  home: number | null;
  away: number | null;
}

export interface ShotFunnelSummary {
  stages: ShotFunnelStage[];
  hasAnyData: boolean;
  homeOnTargetPct: number | null;
  awayOnTargetPct: number | null;
  homeConversionPct: number | null;
  awayConversionPct: number | null;
  hasOwnGoalAnomaly: boolean;
}

export interface UsualSelfPoint {
  side: string;
  tla: string;
  teamName: string;
  match: number | null;
  avg: number | null;
  delta: number | null;
  games: number;
}

export interface UsualSelfSummary {
  xg: UsualSelfPoint[];
  shots: UsualSelfPoint[];
  hasXgData: boolean;
  hasShotsData: boolean;
}

function isFiniteNum(val: number | null | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function safeDiv(num: number | null | undefined, den: number | null | undefined): number | null {
  if (!isFiniteNum(num) || !isFiniteNum(den) || den <= 0) return null;
  const result = num / den;
  return Number.isFinite(result) ? result : null;
}

function roundTo(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function formatSigned(val: number, digits: number): string {
  const rounded = roundTo(val, digits);
  const abs = Math.abs(rounded);
  const prefix = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `${prefix}${digits === 0 ? Math.round(abs) : abs.toFixed(digits)}`;
}

function formatPct(ratio: number | null): string {
  if (!isFiniteNum(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function buildScorelineLieInsight(match: MatchTelemetryData): InsightCardData {
  const hGoals = match.home_score;
  const aGoals = match.away_score;
  const hXg = match.home.rawStats?.expected_goals ?? null;
  const aXg = match.away.rawStats?.expected_goals ?? null;
  const hTla = match.home.team.tla;
  const aTla = match.away.team.tla;

  if (!isFiniteNum(hGoals) || !isFiniteNum(aGoals) || !isFiniteNum(hXg) || !isFiniteNum(aXg)) {
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: '—',
      detail: 'xG data pending',
      supportLine:
        isFiniteNum(hGoals) && isFiniteNum(aGoals)
          ? `${hTla} ${hGoals}–${aGoals} ${aTla} · xG pending`
          : 'Final score & xG pending',
      tone: 'neutral',
      hasData: false,
    };
  }

  const hDiff = hGoals - hXg;
  const aDiff = aGoals - aXg;
  const xgMargin = hXg - aXg;
  const goalMargin = hGoals - aGoals;
  const absXgGap = Math.abs(xgMargin);
  const supportLine = `${hTla} ${hGoals}–${aGoals} ${aTla} · ${hXg.toFixed(2)} vs ${aXg.toFixed(2)} xG`;

  // Smash & Grab: winner lost xG battle by >= 0.75 while winning by >= 1 goal
  if (goalMargin >= 1 && xgMargin <= -0.75) {
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Smash & Grab',
      detail: `${hTla} won despite trailing xG by ${absXgGap.toFixed(2)}`,
      supportLine,
      tone: 'warning',
      hasData: true,
    };
  }
  if (goalMargin <= -1 && xgMargin >= 0.75) {
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Smash & Grab',
      detail: `${aTla} won despite trailing xG by ${absXgGap.toFixed(2)}`,
      supportLine,
      tone: 'warning',
      hasData: true,
    };
  }

  // Clinical: team scored >= +1.0 above xG
  if (hDiff >= 1.0 || aDiff >= 1.0) {
    const isHome = hDiff >= aDiff;
    const team = isHome ? hTla : aTla;
    const diff = isHome ? hDiff : aDiff;
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Clinical Finishing',
      detail: `${team} scored ${formatSigned(diff, 2)} above xG`,
      supportLine,
      tone: 'positive',
      hasData: true,
    };
  }

  // Wasteful: team scored <= -1.0 below xG
  if (hDiff <= -1.0 || aDiff <= -1.0) {
    const isHome = hDiff <= aDiff;
    const team = isHome ? hTla : aTla;
    const diff = isHome ? hDiff : aDiff;
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Wasteful',
      detail: `${team} finished ${formatSigned(diff, 2)} below xG`,
      supportLine,
      tone: 'negative',
      hasData: true,
    };
  }

  // Fair Result: both teams within ±0.75 and aligned with xG balance (or tight draw)
  const bothClose = Math.abs(hDiff) <= 0.75 && Math.abs(aDiff) <= 0.75;
  const alignedWithXg =
    goalMargin === 0
      ? absXgGap < 0.5
      : (goalMargin > 0 && xgMargin >= -0.25) || (goalMargin < 0 && xgMargin <= 0.25);

  if (bothClose && alignedWithXg) {
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Fair Result',
      detail: 'Goals closely matched the chances created',
      supportLine,
      tone: 'info',
      hasData: true,
    };
  }

  // Subtle swing (between 0.50 and 0.99 variance without hitting smash & grab / ±1.0)
  if (goalMargin === 0 && absXgGap >= 0.5) {
    const better = xgMargin > 0 ? hTla : aTla;
    return {
      id: 'scoreline-lie',
      title: 'Did the Scoreline Lie?',
      verdict: 'Slightly Flattered',
      detail: `${better} edged chances (+${absXgGap.toFixed(2)} xG) in a draw`,
      supportLine,
      tone: 'info',
      hasData: true,
    };
  }

  return {
    id: 'scoreline-lie',
    title: 'Did the Scoreline Lie?',
    verdict: 'Broadly Fair',
    detail: 'Small finishing variance shaped the margin',
    supportLine,
    tone: 'info',
    hasData: true,
  };
}

function classifyChanceQuality(xgPerShot: number): {
  label: string;
  tone: InsightTone;
} {
  if (xgPerShot >= 0.14) return { label: 'Big chances', tone: 'positive' };
  if (xgPerShot >= 0.08) return { label: 'Balanced mix', tone: 'info' };
  return { label: 'Low quality', tone: 'warning' };
}

export function buildChanceQualityInsight(match: MatchTelemetryData): InsightCardData {
  const hXg = match.home.rawStats?.expected_goals ?? null;
  const hShots = match.home.rawStats?.shots_total ?? null;
  const aXg = match.away.rawStats?.expected_goals ?? null;
  const aShots = match.away.rawStats?.shots_total ?? null;
  const hTla = match.home.team.tla;
  const aTla = match.away.team.tla;

  const hQ = safeDiv(hXg, hShots);
  const aQ = safeDiv(aXg, aShots);

  if (!isFiniteNum(hQ) && !isFiniteNum(aQ)) {
    return {
      id: 'chance-quality',
      title: 'Chance Quality vs. Volume',
      verdict: '—',
      detail: 'Shot quality data pending',
      supportLine: '— vs — xG/shot',
      tone: 'neutral',
      hasData: false,
    };
  }

  const hStr = isFiniteNum(hQ) ? hQ.toFixed(2) : '—';
  const aStr = isFiniteNum(aQ) ? aQ.toFixed(2) : '—';
  const supportLine = `${hTla} ${hStr} vs ${aStr} ${aTla} xG/shot`;

  if (isFiniteNum(hQ) && isFiniteNum(aQ)) {
    const hClass = classifyChanceQuality(hQ);
    const aClass = classifyChanceQuality(aQ);

    if (hClass.label === aClass.label) {
      return {
        id: 'chance-quality',
        title: 'Chance Quality vs. Volume',
        verdict: hClass.label,
        detail: `Both sides averaged ${((hQ + aQ) / 2).toFixed(2)} xG per shot`,
        supportLine,
        tone: hClass.tone,
        hasData: true,
      };
    }

    const betterIsHome = hQ > aQ;
    const betterTeam = betterIsHome ? hTla : aTla;
    const betterClass = betterIsHome ? hClass : aClass;
    const betterShots = betterIsHome ? hShots : aShots;
    const worseShots = betterIsHome ? aShots : hShots;
    const volumeNote =
      isFiniteNum(betterShots) && isFiniteNum(worseShots) && betterShots < worseShots
        ? ` (${betterShots} vs ${worseShots} shots)`
        : '';

    return {
      id: 'chance-quality',
      title: 'Chance Quality vs. Volume',
      verdict: `${betterTeam}: ${betterClass.label}`,
      detail: `Sharper looks created${volumeNote}`,
      supportLine,
      tone: betterClass.tone,
      hasData: true,
    };
  }

  // Only one side has valid xG / shots_total
  const onlyIsHome = isFiniteNum(hQ);
  const onlyQ = onlyIsHome ? hQ : aQ!;
  const onlyTeam = onlyIsHome ? hTla : aTla;
  const onlyClass = classifyChanceQuality(onlyQ);
  return {
    id: 'chance-quality',
    title: 'Chance Quality vs. Volume',
    verdict: `${onlyTeam}: ${onlyClass.label}`,
    detail: 'Opponent shot quality unavailable',
    supportLine,
    tone: onlyClass.tone,
    hasData: true,
  };
}

interface KeeperMetrics {
  tla: string;
  sideLabel: 'Home' | 'Away';
  saves: number | null;
  goalsPrevented: number | null;
}

function buildKeeperMetrics(
  tla: string,
  sideLabel: 'Home' | 'Away',
  saves: number | null,
  oppXg: number | null,
  goalsConceded: number | null
): KeeperMetrics {
  const gp =
    isFiniteNum(oppXg) && isFiniteNum(goalsConceded) ? oppXg - goalsConceded : null;
  return {
    tla,
    sideLabel,
    saves: isFiniteNum(saves) ? saves : null,
    goalsPrevented: gp,
  };
}

function isStandoutKeeper(k: KeeperMetrics): boolean {
  if (!isFiniteNum(k.saves) || !isFiniteNum(k.goalsPrevented)) return false;
  return (
    (k.saves >= 3 && k.goalsPrevented >= 1.0) ||
    (k.saves >= 5 && k.goalsPrevented >= 0.5)
  );
}

function isBusyKeeper(k: KeeperMetrics): boolean {
  if (!isFiniteNum(k.saves) || !isFiniteNum(k.goalsPrevented)) return false;
  return k.saves >= 5 && k.goalsPrevented > -0.5 && k.goalsPrevented < 0.5;
}

function isToughKeeper(k: KeeperMetrics): boolean {
  return isFiniteNum(k.goalsPrevented) && k.goalsPrevented <= -1.0;
}

function formatKeeperSupport(k: KeeperMetrics): string {
  const parts: string[] = [];
  if (isFiniteNum(k.saves)) {
    parts.push(`${Math.round(k.saves)} ${Math.round(k.saves) === 1 ? 'save' : 'saves'}`);
  }
  if (isFiniteNum(k.goalsPrevented)) {
    parts.push(`${formatSigned(k.goalsPrevented, 1)} goals prevented`);
  }
  return parts.length > 0 ? `${parts.join(' · ')} (${k.sideLabel})` : '—';
}

export function buildKeeperImpactInsight(match: MatchTelemetryData): InsightCardData {
  const hRaw = match.home.rawStats;
  const aRaw = match.away.rawStats;

  // Prefer opponent's expected_goals, fall back to team's expected_goals_conceded
  const homeOppXg = aRaw?.expected_goals ?? hRaw?.expected_goals_conceded ?? null;
  const awayOppXg = hRaw?.expected_goals ?? aRaw?.expected_goals_conceded ?? null;

  const homeKeeper = buildKeeperMetrics(
    match.home.team.tla,
    'Home',
    hRaw?.goalkeeper_saves ?? null,
    homeOppXg,
    match.away_score
  );
  const awayKeeper = buildKeeperMetrics(
    match.away.team.tla,
    'Away',
    aRaw?.goalkeeper_saves ?? null,
    awayOppXg,
    match.home_score
  );

  const hasAny =
    isFiniteNum(homeKeeper.saves) ||
    isFiniteNum(homeKeeper.goalsPrevented) ||
    isFiniteNum(awayKeeper.saves) ||
    isFiniteNum(awayKeeper.goalsPrevented);

  if (!hasAny) {
    return {
      id: 'keeper-impact',
      title: 'Keeper Impact',
      verdict: '—',
      detail: 'Goalkeeping stats pending',
      supportLine: '— saves · — goals prevented',
      tone: 'neutral',
      hasData: false,
    };
  }

  const keepers = [homeKeeper, awayKeeper];
  const standouts = keepers.filter(isStandoutKeeper);
  if (standouts.length > 0) {
    const best = standouts.sort(
      (a, b) => (b.goalsPrevented ?? -99) - (a.goalsPrevented ?? -99)
    )[0];
    return {
      id: 'keeper-impact',
      title: 'Keeper Impact',
      verdict: 'Standout Display',
      detail: `${best.tla} keeper kept their side in it`,
      supportLine: formatKeeperSupport(best),
      tone: 'positive',
      hasData: true,
    };
  }

  const busy = keepers.filter(isBusyKeeper);
  if (busy.length > 0) {
    const busiest = busy.sort((a, b) => (b.saves ?? 0) - (a.saves ?? 0))[0];
    return {
      id: 'keeper-impact',
      title: 'Keeper Impact',
      verdict: 'Busy Night',
      detail: `${busiest.tla} keeper faced heavy traffic`,
      supportLine: formatKeeperSupport(busiest),
      tone: 'warning',
      hasData: true,
    };
  }

  const tough = keepers.filter(isToughKeeper);
  if (tough.length > 0) {
    const worst = tough.sort(
      (a, b) => (a.goalsPrevented ?? 99) - (b.goalsPrevented ?? 99)
    )[0];
    return {
      id: 'keeper-impact',
      title: 'Keeper Impact',
      verdict: 'Tough Night',
      detail: `${worst.tla} conceded more than expected`,
      supportLine: formatKeeperSupport(worst),
      tone: 'negative',
      hasData: true,
    };
  }

  // Routine / partial fallback: surface whichever keeper made more saves
  const featured = [...keepers].sort((a, b) => {
    const saveDiff = (b.saves ?? -1) - (a.saves ?? -1);
    if (saveDiff !== 0) return saveDiff;
    return (b.goalsPrevented ?? -99) - (a.goalsPrevented ?? -99);
  })[0];

  const hasBothComplete =
    isFiniteNum(homeKeeper.saves) &&
    isFiniteNum(homeKeeper.goalsPrevented) &&
    isFiniteNum(awayKeeper.saves) &&
    isFiniteNum(awayKeeper.goalsPrevented);

  return {
    id: 'keeper-impact',
    title: 'Keeper Impact',
    verdict: hasBothComplete ? 'Quiet / Routine' : 'Partial Data',
    detail: hasBothComplete
      ? 'Neither keeper was forced into heroics'
      : 'Waiting on remaining keeper metrics',
    supportLine: formatKeeperSupport(featured),
    tone: hasBothComplete ? 'info' : 'neutral',
    hasData: true,
  };
}

export function buildShockFactorInsight(match: MatchTelemetryData): InsightCardData {
  const pred = match.predictionV2;
  const hGoals = match.home_score;
  const aGoals = match.away_score;

  if (!pred || !isFiniteNum(hGoals) || !isFiniteNum(aGoals)) {
    return {
      id: 'shock-factor',
      title: 'Pre-Match Shock Factor',
      verdict: '—',
      detail: 'No pre-match snapshot saved for this earlier fixture',
      supportLine: pred
        ? `Pre-match: ${formatPct(pred.prob_home)} · ${formatPct(pred.prob_draw)} · ${formatPct(pred.prob_away)}`
        : 'Historical snapshot unavailable',
      tone: 'neutral',
      hasData: false,
    };
  }

  const pH = pred.prob_home;
  const pD = pred.prob_draw;
  const pA = pred.prob_away;
  if (!isFiniteNum(pH) || !isFiniteNum(pD) || !isFiniteNum(pA)) {
    return {
      id: 'shock-factor',
      title: 'Pre-Match Shock Factor',
      verdict: '—',
      detail: 'No pre-match snapshot saved for this earlier fixture',
      supportLine: 'Historical snapshot unavailable',
      tone: 'neutral',
      hasData: false,
    };
  }

  const supportLine = `Pre-match: ${Math.round(pH * 100)}% · ${Math.round(pD * 100)}% · ${Math.round(pA * 100)}%`;

  const outcome: 'Home' | 'Draw' | 'Away' =
    hGoals > aGoals ? 'Home' : hGoals < aGoals ? 'Away' : 'Draw';
  const rawOutcomeProb = outcome === 'Home' ? pH : outcome === 'Away' ? pA : pD;
  const outcomePct = Math.round(rawOutcomeProb * 100);

  // Confirmed Decision #2 guard: balanced draw odds (~26–29%) should not trigger "Mild Surprise"
  if (outcome === 'Draw' && Math.abs(pH - pA) < 0.15) {
    return {
      id: 'shock-factor',
      title: 'Pre-Match Shock Factor',
      verdict: 'Tight Contest',
      detail: `Went to form — evenly matched pre-match (${outcomePct}% draw)`,
      supportLine,
      tone: 'info',
      hasData: true,
    };
  }

  if (outcome === pred.favored || outcomePct >= 40) {
    return {
      id: 'shock-factor',
      title: 'Pre-Match Shock Factor',
      verdict: 'Went to Form',
      detail: `Result matched expectations — ${outcomePct}% pre-match`,
      supportLine,
      tone: 'positive',
      hasData: true,
    };
  }

  if (outcomePct < 25) {
    return {
      id: 'shock-factor',
      title: 'Pre-Match Shock Factor',
      verdict: 'Big Upset',
      detail: `Big upset — given just ${outcomePct}% pre-match`,
      supportLine,
      tone: 'negative',
      hasData: true,
    };
  }

  return {
    id: 'shock-factor',
    title: 'Pre-Match Shock Factor',
    verdict: 'Mild Surprise',
    detail: `Slight surprise — given ${outcomePct}% pre-match`,
    supportLine,
    tone: 'warning',
    hasData: true,
  };
}

export function buildAllPostMatchInsights(match: MatchTelemetryData): InsightCardData[] {
  return [
    buildScorelineLieInsight(match),
    buildChanceQualityInsight(match),
    buildKeeperImpactInsight(match),
    buildShockFactorInsight(match),
  ];
}

export function buildShotFunnelSummary(match: MatchTelemetryData): ShotFunnelSummary {
  const hShots = match.home.rawStats?.shots_total ?? null;
  const aShots = match.away.rawStats?.shots_total ?? null;
  const hSot = match.home.rawStats?.shots_on_target ?? null;
  const aSot = match.away.rawStats?.shots_on_target ?? null;
  const hGoals = match.home_score;
  const aGoals = match.away_score;

  const hasAnyData =
    isFiniteNum(hShots) || isFiniteNum(aShots) || isFiniteNum(hSot) || isFiniteNum(aSot);

  const stages: ShotFunnelStage[] = [
    {
      stage: 'Total Shots',
      shortStage: 'Shots',
      home: isFiniteNum(hShots) ? hShots : null,
      away: isFiniteNum(aShots) ? aShots : null,
    },
    {
      stage: 'Shots on Target',
      shortStage: 'On Target',
      home: isFiniteNum(hSot) ? hSot : null,
      away: isFiniteNum(aSot) ? aSot : null,
    },
    {
      stage: 'Goals',
      shortStage: 'Goals',
      home: isFiniteNum(hGoals) ? hGoals : null,
      away: isFiniteNum(aGoals) ? aGoals : null,
    },
  ];

  const hasOwnGoalAnomaly =
    (isFiniteNum(hGoals) && isFiniteNum(hSot) && hGoals > hSot) ||
    (isFiniteNum(aGoals) && isFiniteNum(aSot) && aGoals > aSot);

  return {
    stages,
    hasAnyData,
    homeOnTargetPct: safeDiv(hSot, hShots),
    awayOnTargetPct: safeDiv(aSot, aShots),
    homeConversionPct: safeDiv(hGoals, hSot),
    awayConversionPct: safeDiv(aGoals, aSot),
    hasOwnGoalAnomaly,
  };
}

export function buildUsualSelfSummary(match: MatchTelemetryData): UsualSelfSummary {
  const hRaw = match.home.rawStats;
  const aRaw = match.away.rawStats;
  const hAvg = match.home.seasonRawAverages;
  const aAvg = match.away.seasonRawAverages;

  const hXgMatch = isFiniteNum(hRaw?.expected_goals) ? hRaw.expected_goals : null;
  const aXgMatch = isFiniteNum(aRaw?.expected_goals) ? aRaw.expected_goals : null;
  const hXgAvg = hAvg.games_with_xg > 0 && isFiniteNum(hAvg.xg_avg) ? hAvg.xg_avg : null;
  const aXgAvg = aAvg.games_with_xg > 0 && isFiniteNum(aAvg.xg_avg) ? aAvg.xg_avg : null;

  const hShotsMatch = isFiniteNum(hRaw?.shots_total) ? hRaw.shots_total : null;
  const aShotsMatch = isFiniteNum(aRaw?.shots_total) ? aRaw.shots_total : null;
  const hShotsAvg =
    hAvg.games_with_shots > 0 && isFiniteNum(hAvg.shots_avg) ? hAvg.shots_avg : null;
  const aShotsAvg =
    aAvg.games_with_shots > 0 && isFiniteNum(aAvg.shots_avg) ? aAvg.shots_avg : null;

  const xg: UsualSelfPoint[] = [
    {
      side: 'Home',
      tla: match.home.team.tla,
      teamName: match.home.team.name,
      match: hXgMatch,
      avg: hXgAvg,
      delta: isFiniteNum(hXgMatch) && isFiniteNum(hXgAvg) ? roundTo(hXgMatch - hXgAvg, 2) : null,
      games: hAvg.games_with_xg,
    },
    {
      side: 'Away',
      tla: match.away.team.tla,
      teamName: match.away.team.name,
      match: aXgMatch,
      avg: aXgAvg,
      delta: isFiniteNum(aXgMatch) && isFiniteNum(aXgAvg) ? roundTo(aXgMatch - aXgAvg, 2) : null,
      games: aAvg.games_with_xg,
    },
  ];

  const shots: UsualSelfPoint[] = [
    {
      side: 'Home',
      tla: match.home.team.tla,
      teamName: match.home.team.name,
      match: hShotsMatch,
      avg: hShotsAvg,
      delta:
        isFiniteNum(hShotsMatch) && isFiniteNum(hShotsAvg)
          ? roundTo(hShotsMatch - hShotsAvg, 1)
          : null,
      games: hAvg.games_with_shots,
    },
    {
      side: 'Away',
      tla: match.away.team.tla,
      teamName: match.away.team.name,
      match: aShotsMatch,
      avg: aShotsAvg,
      delta:
        isFiniteNum(aShotsMatch) && isFiniteNum(aShotsAvg)
          ? roundTo(aShotsMatch - aShotsAvg, 1)
          : null,
      games: aAvg.games_with_shots,
    },
  ];

  return {
    xg,
    shots,
    hasXgData: xg.some((p) => isFiniteNum(p.match) || isFiniteNum(p.avg)),
    hasShotsData: shots.some((p) => isFiniteNum(p.match) || isFiniteNum(p.avg)),
  };
}
