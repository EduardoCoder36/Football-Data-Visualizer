'use client';

import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { useTheme } from '@/components/theme/ThemeProvider';
import { MatchTelemetryData } from '@/lib/queries/matches';
import {
  buildAllPostMatchInsights,
  buildShotFunnelSummary,
  buildUsualSelfSummary,
  InsightTone,
  UsualSelfPoint,
} from '@/lib/matches/postMatchInsights';

export interface PostMatchCardProps {
  match: MatchTelemetryData;
}

interface StatRowConfig {
  label: string;
  homeVal: number | null;
  awayVal: number | null;
  digits?: number;
}

const HOME_COLOR_LIGHT = '#0284c7';
const HOME_COLOR_DARK = '#38bdf8';
const AWAY_COLOR_LIGHT = '#ea580c';
const AWAY_COLOR_DARK = '#fb923c';
const AVG_COLOR_LIGHT = '#94a3b8';
const AVG_COLOR_DARK = '#64748b';
const MATCH_COLOR_LIGHT = '#0284c7';
const MATCH_COLOR_DARK = '#38bdf8';

const TONE_BADGE_CLASSES: Record<InsightTone, string> = {
  positive:
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300',
  negative:
    'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300',
  warning:
    'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300',
  info:
    'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300',
  neutral:
    'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
};

function formatKickoff(iso: string): string {
  if (!iso) return 'TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtStat(val: number | null, digits = 0): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return digits === 0 ? String(Math.round(val)) : val.toFixed(digits);
}

function fmtRatioPct(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center dark:border-slate-700 dark:bg-brand-stadium/30">
      <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
        Data Pending
      </span>
      <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {message}
      </p>
    </div>
  );
}

function DeltaPill({
  point,
  unit,
  digits,
}: {
  point: UsualSelfPoint;
  unit: string;
  digits: number;
}) {
  if (point.delta === null || !Number.isFinite(point.delta)) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
        {point.tla}: — {unit}
      </span>
    );
  }
  const rounded = Number(point.delta.toFixed(digits));
  const isUp = rounded > 0;
  const isDown = rounded < 0;
  const arrow = isUp ? '↑' : isDown ? '↓' : '→';
  const sign = isUp ? '+' : isDown ? '−' : '';
  const absText = Math.abs(rounded).toFixed(digits);
  const toneClass = isUp
    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300'
    : isDown
    ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300'
    : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${toneClass}`}
    >
      <span>{point.tla}:</span>
      <span>
        {arrow} {sign}
        {absText} {unit} vs avg
      </span>
    </span>
  );
}

export const PostMatchCard: React.FC<PostMatchCardProps> = ({ match }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const homeColor = isDark ? HOME_COLOR_DARK : HOME_COLOR_LIGHT;
  const awayColor = isDark ? AWAY_COLOR_DARK : AWAY_COLOR_LIGHT;
  const avgColor = isDark ? AVG_COLOR_DARK : AVG_COLOR_LIGHT;
  const matchBarColor = isDark ? MATCH_COLOR_DARK : MATCH_COLOR_LIGHT;
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#cbd5e1' : '#334155';
  const legendTextColor = isDark ? '#cbd5e1' : '#334155';
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#cbd5e1',
    borderRadius: '0.5rem',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  const hRaw = match.home.rawStats;
  const aRaw = match.away.rawStats;

  const statRows: StatRowConfig[] = [
    {
      label: 'Expected Goals (xG)',
      homeVal: hRaw?.expected_goals ?? null,
      awayVal: aRaw?.expected_goals ?? null,
      digits: 2,
    },
    {
      label: 'Shots',
      homeVal: hRaw?.shots_total ?? null,
      awayVal: aRaw?.shots_total ?? null,
    },
    {
      label: 'Shots on Target',
      homeVal: hRaw?.shots_on_target ?? null,
      awayVal: aRaw?.shots_on_target ?? null,
    },
    {
      label: 'Goalkeeper Saves',
      homeVal: hRaw?.goalkeeper_saves ?? null,
      awayVal: aRaw?.goalkeeper_saves ?? null,
    },
    {
      label: 'Corners',
      homeVal: hRaw?.corners ?? null,
      awayVal: aRaw?.corners ?? null,
    },
    {
      label: 'Fouls',
      homeVal: hRaw?.fouls ?? null,
      awayVal: aRaw?.fouls ?? null,
    },
    {
      label: 'Yellow Cards',
      homeVal: hRaw?.yellow_cards ?? null,
      awayVal: aRaw?.yellow_cards ?? null,
    },
    {
      label: 'Red Cards',
      homeVal: hRaw?.red_cards ?? null,
      awayVal: aRaw?.red_cards ?? null,
    },
  ];

  const populatedCount = statRows.filter(
    (r) => r.homeVal !== null || r.awayVal !== null
  ).length;
  const hasAnyStats = populatedCount > 0;
  const isPartial = hasAnyStats && populatedCount < statRows.length;

  const hasScore = match.home_score !== null && match.away_score !== null;
  const htDisplay =
    match.half_time_home_score !== null && match.half_time_away_score !== null
      ? `HT ${match.half_time_home_score} – ${match.half_time_away_score}`
      : null;

  const insights = useMemo(() => buildAllPostMatchInsights(match), [match]);
  const shotFunnel = useMemo(() => buildShotFunnelSummary(match), [match]);
  const usualSelf = useMemo(() => buildUsualSelfSummary(match), [match]);

  const funnelMax = useMemo(() => {
    let maxVal = 0;
    shotFunnel.stages.forEach((s) => {
      if (s.home !== null && Number.isFinite(s.home)) maxVal = Math.max(maxVal, s.home);
      if (s.away !== null && Number.isFinite(s.away)) maxVal = Math.max(maxVal, s.away);
    });
    return Math.max(1, Math.ceil(maxVal * 1.15));
  }, [shotFunnel.stages]);

  const xgMax = useMemo(() => {
    let maxVal = 0;
    usualSelf.xg.forEach((p) => {
      if (p.match !== null && Number.isFinite(p.match)) maxVal = Math.max(maxVal, p.match);
      if (p.avg !== null && Number.isFinite(p.avg)) maxVal = Math.max(maxVal, p.avg);
    });
    return Math.max(1, Number((maxVal * 1.2).toFixed(1)));
  }, [usualSelf.xg]);

  const shotsMax = useMemo(() => {
    let maxVal = 0;
    usualSelf.shots.forEach((p) => {
      if (p.match !== null && Number.isFinite(p.match)) maxVal = Math.max(maxVal, p.match);
      if (p.avg !== null && Number.isFinite(p.avg)) maxVal = Math.max(maxVal, p.avg);
    });
    return Math.max(5, Math.ceil(maxVal * 1.15));
  }, [usualSelf.shots]);

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
      {/* Header / Final Scoreline */}
      <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-4 sm:px-6 dark:border-slate-800 dark:bg-brand-stadium/70">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300">
              Full Time
            </span>
            <span className="font-semibold text-slate-600 dark:text-slate-400">
              Matchweek {match.matchday}
            </span>
          </div>
          <span className="text-slate-600 dark:text-slate-400">
            {formatKickoff(match.kickoff)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 sm:gap-6">
          {/* Home Team */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right sm:gap-3">
            <div className="min-w-0">
              <div className="text-sm font-black text-slate-900 sm:hidden dark:text-white">
                {match.home.team.tla}
              </div>
              <div className="hidden truncate text-base font-black text-slate-900 sm:block dark:text-white">
                {match.home.team.name}
              </div>
              <div className="whitespace-nowrap font-mono text-[10.5px] font-semibold text-sky-700 sm:text-[11px] dark:text-sky-400">
                Home
                {hRaw?.expected_goals !== null && hRaw?.expected_goals !== undefined
                  ? ` · ${hRaw.expected_goals.toFixed(2)} xG`
                  : ''}
              </div>
            </div>
            <GenericTeamCrest
              team={{
                id: match.home.team.id,
                name: match.home.team.name,
                tla: match.home.team.tla,
              }}
              size={34}
            />
          </div>

          {/* Scoreline */}
          <div className="flex shrink-0 flex-col items-center">
            <div className="whitespace-nowrap rounded-xl border border-slate-300/90 bg-white px-3 py-1.5 font-mono text-lg font-black tabular-nums text-slate-900 shadow-sm sm:px-4 sm:text-2xl dark:border-slate-700 dark:bg-brand-black dark:text-white dark:shadow-none">
              {hasScore ? `${match.home_score} – ${match.away_score}` : '—'}
            </div>
            {htDisplay && (
              <span className="mt-1 whitespace-nowrap font-mono text-[10.5px] font-medium text-slate-600 sm:text-[11px] dark:text-slate-400">
                {htDisplay}
              </span>
            )}
          </div>

          {/* Away Team */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <GenericTeamCrest
              team={{
                id: match.away.team.id,
                name: match.away.team.name,
                tla: match.away.team.tla,
              }}
              size={34}
            />
            <div className="min-w-0">
              <div className="text-sm font-black text-slate-900 sm:hidden dark:text-white">
                {match.away.team.tla}
              </div>
              <div className="hidden truncate text-base font-black text-slate-900 sm:block dark:text-white">
                {match.away.team.name}
              </div>
              <div className="whitespace-nowrap font-mono text-[10.5px] font-semibold text-orange-700 sm:text-[11px] dark:text-orange-400">
                Away
                {aRaw?.expected_goals !== null && aRaw?.expected_goals !== undefined
                  ? ` · ${aRaw.expected_goals.toFixed(2)} xG`
                  : ''}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Body: Existing 8-Row Stats on top, Insights & Visuals below */}
      <div className="space-y-6 p-4 sm:p-6">
        {/* Section 1: Existing 8-Row Post-Match Stat Comparison Bars */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Post-Match Stats
            </h4>
            {isPartial && (
              <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                Some detailed stats pending
              </span>
            )}
          </div>

          {!hasAnyStats ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center dark:border-slate-700 dark:bg-brand-stadium/30">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Detailed match stats are not available yet for this fixture.
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Verified shots, saves, corners, fouls, cards, and xG appear here once published.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {statRows.map((row) => {
                const digits = row.digits ?? 0;
                const hVal = row.homeVal;
                const aVal = row.awayVal;
                const bothPresent = hVal !== null && aVal !== null;
                const total = bothPresent ? hVal + aVal : 0;
                const homePct =
                  bothPresent && total > 0 ? Math.round((hVal / total) * 100) : 50;
                const awayPct = bothPresent && total > 0 ? 100 - homePct : 50;

                return (
                  <div key={row.label} className="space-y-1">
                    <div className="grid grid-cols-3 items-center text-xs">
                      <span className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400">
                        {fmtStat(hVal, digits)}
                      </span>
                      <span className="text-center font-medium text-slate-700 dark:text-slate-300">
                        {row.label}
                      </span>
                      <span className="text-right font-mono font-bold tabular-nums text-orange-700 dark:text-orange-400">
                        {fmtStat(aVal, digits)}
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800/90">
                      {bothPresent && total > 0 ? (
                        <>
                          <div
                            className="h-full bg-sky-600 transition-all dark:bg-sky-400"
                            style={{ width: `${homePct}%` }}
                          />
                          <div
                            className="h-full bg-orange-600 transition-all dark:bg-orange-400"
                            style={{ width: `${awayPct}%` }}
                          />
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: 4 Fan-Friendly Insight Cards */}
        <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Post-Match Insights
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {insights.map((card) => (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40"
              >
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    {card.title}
                  </div>
                  <div className="mt-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${TONE_BADGE_CLASSES[card.tone]}`}
                    >
                      {card.verdict}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {card.detail}
                  </p>
                </div>
                <div className="mt-3 border-t border-slate-200/80 pt-2 font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
                  {card.supportLine}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: 2 Responsive Recharts Visuals */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Visual 1: The Shot Funnel */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-brand-stadium/35">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  The Shot Funnel
                </h5>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Total shots narrowed down to shots on target and goals
                </p>
              </div>
            </div>

            {!shotFunnel.hasAnyData ? (
              <ChartEmptyState message="Shot funnel data appears once shots and shots on target are published for this fixture." />
            ) : (
              <>
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={shotFunnel.stages}
                      margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                      barGap={6}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis
                        dataKey="stage"
                        tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: gridColor }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, funnelMax]}
                        allowDecimals={false}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: '11px', color: legendTextColor }}
                        iconType="circle"
                      />
                      <Bar
                        dataKey="home"
                        name={match.home.team.tla}
                        fill={homeColor}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={36}
                      />
                      <Bar
                        dataKey="away"
                        name={match.away.team.tla}
                        fill={awayColor}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Conversion Caption */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-[11px] dark:border-slate-800/80">
                  <div className="font-mono font-medium tabular-nums text-sky-700 dark:text-sky-400">
                    {match.home.team.tla}: {fmtRatioPct(shotFunnel.homeOnTargetPct)} on target ·{' '}
                    {fmtRatioPct(shotFunnel.homeConversionPct)} scored
                  </div>
                  <div className="font-mono font-medium tabular-nums text-orange-700 dark:text-orange-400">
                    {match.away.team.tla}: {fmtRatioPct(shotFunnel.awayOnTargetPct)} on target ·{' '}
                    {fmtRatioPct(shotFunnel.awayConversionPct)} scored
                  </div>
                </div>

                {shotFunnel.hasOwnGoalAnomaly && (
                  <p className="mt-1.5 text-[10px] italic text-slate-600 dark:text-slate-400">
                    Goals can exceed shots on target when own goals occur.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Visual 2: Today vs. Their Usual Self */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-brand-stadium/35">
            <div className="mb-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Today vs. Their Usual Self
              </h5>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Match output compared to each club&apos;s current-season per-game average
              </p>
            </div>

            {!usualSelf.hasXgData && !usualSelf.hasShotsData ? (
              <ChartEmptyState message="Season comparison appears once verified match stats and season averages are available." />
            ) : (
              <div className="flex flex-1 flex-col justify-between gap-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Paired Sub-Chart A: xG */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-slate-800/80 dark:bg-brand-black/30">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Expected Goals (xG)
                    </div>
                    {!usualSelf.hasXgData ? (
                      <div className="flex h-[155px] items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                        —
                      </div>
                    ) : (
                      <div className="h-[155px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={usualSelf.xg}
                            margin={{ top: 6, right: 6, left: -22, bottom: 2 }}
                            barGap={4}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                            <XAxis
                              dataKey="tla"
                              tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
                              axisLine={{ stroke: gridColor }}
                              tickLine={false}
                            />
                            <YAxis
                              domain={[0, xgMax]}
                              tick={{ fill: axisTickColor, fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              cursor={{
                                fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)',
                              }}
                              formatter={(value) =>
                                typeof value === 'number' && Number.isFinite(value)
                                  ? value.toFixed(2)
                                  : '—'
                              }
                            />
                            <Legend
                              wrapperStyle={{ fontSize: '10px', color: legendTextColor }}
                              iconType="circle"
                            />
                            <Bar
                              dataKey="match"
                              name="Match"
                              fill={matchBarColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={26}
                            />
                            <Bar
                              dataKey="avg"
                              name="Season Avg"
                              fill={avgColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={26}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {usualSelf.xg.map((pt) => (
                        <DeltaPill key={`xg-${pt.side}`} point={pt} unit="xG" digits={2} />
                      ))}
                    </div>
                  </div>

                  {/* Paired Sub-Chart B: Total Shots */}
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-slate-800/80 dark:bg-brand-black/30">
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Total Shots
                    </div>
                    {!usualSelf.hasShotsData ? (
                      <div className="flex h-[155px] items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                        —
                      </div>
                    ) : (
                      <div className="h-[155px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={usualSelf.shots}
                            margin={{ top: 6, right: 6, left: -22, bottom: 2 }}
                            barGap={4}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                            <XAxis
                              dataKey="tla"
                              tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
                              axisLine={{ stroke: gridColor }}
                              tickLine={false}
                            />
                            <YAxis
                              domain={[0, shotsMax]}
                              allowDecimals={false}
                              tick={{ fill: axisTickColor, fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              cursor={{
                                fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)',
                              }}
                              formatter={(value) =>
                                typeof value === 'number' && Number.isFinite(value)
                                  ? value.toFixed(1)
                                  : '—'
                              }
                            />
                            <Legend
                              wrapperStyle={{ fontSize: '10px', color: legendTextColor }}
                              iconType="circle"
                            />
                            <Bar
                              dataKey="match"
                              name="Match"
                              fill={awayColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={26}
                            />
                            <Bar
                              dataKey="avg"
                              name="Season Avg"
                              fill={avgColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={26}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {usualSelf.shots.map((pt) => (
                        <DeltaPill key={`shots-${pt.side}`} point={pt} unit="shots" digits={1} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </article>
  );
};

export default PostMatchCard;
