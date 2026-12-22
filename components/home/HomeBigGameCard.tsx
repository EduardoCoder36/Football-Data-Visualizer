import React from 'react';
import Link from 'next/link';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { UnderlyingFormBars } from '@/components/models/UnderlyingFormBars';
import { HomeBigGameData, HomeBigGameTeam } from '@/lib/queries/homeOverview';

function formatClubDisplay(name: string): string {
  return name.replace(/\s+(FC|AFC)$/i, '').trim();
}

function formatKickoff(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Kickoff TBD';
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFormBadgeClass(result: 'W' | 'D' | 'L'): string {
  if (result === 'W') {
    return 'border-emerald-700/25 bg-emerald-100 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-500/20 dark:text-emerald-200';
  }
  if (result === 'D') {
    return 'border-slate-400/50 bg-slate-200/80 text-slate-900 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-100';
  }
  return 'border-rose-700/25 bg-rose-100 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-200';
}

function TeamFormMiniCard({ team, venueLabel }: { team: HomeBigGameTeam; venueLabel: 'Home' | 'Away' }) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/85 p-3.5 dark:border-slate-800 dark:bg-brand-black/60">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <GenericTeamCrest
            team={{ id: team.id, name: team.name, tla: team.tla }}
            size={24}
          />
          <div className="min-w-0">
            <span className="block truncate text-xs font-extrabold text-slate-900 dark:text-white">
              {team.tla} · {venueLabel} Form
            </span>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[10.5px] font-bold text-slate-600 dark:text-slate-400">
          Last {team.form.length}
        </span>
      </div>

      {/* W/D/L Sequence */}
      <div
        className="mt-2.5 flex flex-wrap items-center gap-1.5"
        aria-label={`${team.shortName} last ${team.form.length} results`}
      >
        {team.form.map((m) => (
          <span
            key={m.fixtureId}
            title={`${m.result} ${m.scoreline} vs ${m.opponentTla} (${m.venue})`}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md border font-mono text-[11px] font-black ${getFormBadgeClass(
              m.result
            )}`}
          >
            {m.result}
          </span>
        ))}
      </div>

      {/* Scoring & Conceding Trend */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-200/80 pt-2 text-[11px] text-slate-700 dark:border-slate-800/80 dark:text-slate-300">
        <span className="font-semibold">
          Scored <span className="font-mono font-bold text-slate-900 dark:text-white">{team.last5GoalsFor}</span>
          {' · '}
          Conceded <span className="font-mono font-bold text-slate-900 dark:text-white">{team.last5GoalsAgainst}</span>
        </span>
        {team.last5AvgXg !== null && team.last5AvgXga !== null && (
          <span className="font-mono text-[10.5px] text-slate-600 dark:text-slate-400">
            xG/game {team.last5AvgXg.toFixed(2)} · xGA/game {team.last5AvgXga.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}

export interface HomeBigGameCardProps {
  bigGame: HomeBigGameData | null;
  upcomingGw: number;
}

export function HomeBigGameCard({ bigGame, upcomingGw }: HomeBigGameCardProps) {
  if (!bigGame) {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-300/80 bg-white/95 p-6 shadow-sm dark:border-slate-800/90 dark:bg-brand-stadium/85">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-cyan-day dark:text-brand-cyan">
            Gameweek {upcomingGw} Spotlight
          </p>
          <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">
            Featured Big Game
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            The next headline fixture will appear here once upcoming match schedules are published.
          </p>
        </div>
      </div>
    );
  }

  const homePct = bigGame.probHome !== null ? Math.round(bigGame.probHome * 100) : null;
  const drawPct = bigGame.probDraw !== null ? Math.round(bigGame.probDraw * 100) : null;
  const awayPct =
    homePct !== null && drawPct !== null ? Math.max(0, 100 - homePct - drawPct) : null;

  return (
    <article
      aria-labelledby="big-game-heading"
      className="flex h-full flex-col justify-between rounded-2xl border border-slate-300/80 bg-white/95 p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-6 dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      <div>
        {/* Eyebrow Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
              GW {bigGame.matchday} Big Game
            </span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {formatKickoff(bigGame.kickoff)}
            </span>
          </div>
        </div>

        <h2
          id="big-game-heading"
          className="sr-only"
        >
          Gameweek {bigGame.matchday} Featured Big Game: {bigGame.home.shortName} vs{' '}
          {bigGame.away.shortName}
        </h2>

        {/* Headline Matchup */}
        <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
          {/* Home Club */}
          <div className="flex min-w-0 flex-col items-center text-center sm:flex-row sm:justify-end sm:text-right sm:gap-3">
            <div className="order-2 mt-2 min-w-0 sm:order-1 sm:mt-0">
              <div className="text-sm font-black leading-tight tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {formatClubDisplay(bigGame.home.shortName)}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:justify-end">
                <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-black text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  #{bigGame.home.rank}
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {bigGame.home.points} pts
                </span>
              </div>
              {bigGame.home.formScore !== null && (
                <div className="mt-1.5 flex items-center justify-center gap-1.5 sm:justify-end">
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    Form
                  </span>
                  <UnderlyingFormBars
                    formScore={bigGame.home.formScore}
                    teamName={formatClubDisplay(bigGame.home.shortName)}
                    align="right"
                    showLabel
                  />
                </div>
              )}
            </div>
            <div className="order-1 shrink-0 sm:order-2">
              <GenericTeamCrest
                team={{ id: bigGame.home.id, name: bigGame.home.name, tla: bigGame.home.tla }}
                size={46}
              />
            </div>
          </div>

          {/* Center Projected xG Pill */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-2 text-center sm:px-3.5 dark:border-slate-800 dark:bg-brand-black/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Proj. xG
            </span>
            <span className="mt-0.5 whitespace-nowrap font-mono text-sm font-black tabular-nums text-slate-900 sm:text-base dark:text-white">
              {bigGame.projectedHomeXg !== null && bigGame.projectedAwayXg !== null
                ? `${bigGame.projectedHomeXg.toFixed(2)} – ${bigGame.projectedAwayXg.toFixed(2)}`
                : 'vs'}
            </span>
          </div>

          {/* Away Club */}
          <div className="flex min-w-0 flex-col items-center text-center sm:flex-row sm:text-left sm:gap-3">
            <div className="shrink-0">
              <GenericTeamCrest
                team={{ id: bigGame.away.id, name: bigGame.away.name, tla: bigGame.away.tla }}
                size={46}
              />
            </div>
            <div className="mt-2 min-w-0 sm:mt-0">
              <div className="text-sm font-black leading-tight tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {formatClubDisplay(bigGame.away.shortName)}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-black text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  #{bigGame.away.rank}
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {bigGame.away.points} pts
                </span>
              </div>
              {bigGame.away.formScore !== null && (
                <div className="mt-1.5 flex items-center justify-center gap-1.5 sm:justify-start">
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    Form
                  </span>
                  <UnderlyingFormBars
                    formScore={bigGame.away.formScore}
                    teamName={formatClubDisplay(bigGame.away.shortName)}
                    align="left"
                    showLabel
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Win / Draw / Away Probability Bar */}
        {homePct !== null && drawPct !== null && awayPct !== null && (
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
              <span className="text-sky-800 dark:text-sky-300">
                {bigGame.home.tla} Win {homePct}%
              </span>
              <span className="text-slate-700 dark:text-slate-300">Draw {drawPct}%</span>
              <span className="text-brand-green-day dark:text-brand-green">
                {bigGame.away.tla} Win {awayPct}%
              </span>
            </div>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              role="img"
              aria-label={`Win probabilities: ${bigGame.home.shortName} ${homePct} percent, Draw ${drawPct} percent, ${bigGame.away.shortName} ${awayPct} percent`}
            >
              <div className="h-full bg-sky-700 dark:bg-sky-400" style={{ width: `${homePct}%` }} />
              <div
                className="h-full bg-slate-400 dark:bg-slate-500"
                style={{ width: `${drawPct}%` }}
              />
              <div
                className="h-full bg-brand-green-day dark:bg-brand-green"
                style={{ width: `${awayPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Side-by-Side Form Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TeamFormMiniCard team={bigGame.home} venueLabel="Home" />
          <TeamFormMiniCard team={bigGame.away} venueLabel="Away" />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/matches"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/90 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-brand-cyan-day/60 hover:bg-white hover:text-brand-cyan-day focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-200 dark:hover:border-brand-cyan/60 dark:hover:text-brand-cyan"
          >
            <span>Match Preview</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/v2"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-cyan-day/12 px-3.5 py-2 text-xs font-bold text-brand-cyan-day transition-colors hover:bg-brand-cyan-day/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan dark:hover:bg-brand-cyan/25"
          >
            <span>GW {bigGame.matchday} Forecast</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export default HomeBigGameCard;
