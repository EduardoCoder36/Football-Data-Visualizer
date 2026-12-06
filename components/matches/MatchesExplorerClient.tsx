'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { MatchTelemetryCard } from '@/components/matches/MatchTelemetryCard';
import { MatchMetricsTable } from '@/components/matches/MatchMetricsTable';
import { MatchesExplorerPayload, MatchTelemetryData } from '@/lib/queries/matches';

export interface MatchesExplorerClientProps {
  initialData: MatchesExplorerPayload;
}

function formatShortKickoff(iso: string): string {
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

function getRowStatusClasses(status: MatchTelemetryData['status']): string {
  switch (status) {
    case 'FINISHED':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'LIVE':
    case 'IN_PLAY':
    case 'PAUSED':
      return 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-300';
    case 'POSTPONED':
    case 'CANCELLED':
      return 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300';
  }
}

export const MatchesExplorerClient: React.FC<MatchesExplorerClientProps> = ({
  initialData,
}) => {
  const { season, defaultMatchday, availableMatchdays, matches } = initialData;

  const [selectedMatchday, setSelectedMatchday] = useState<number>(defaultMatchday);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [userInteracted, setUserInteracted] = useState(false);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Auto-center selected gameweek pill in the horizontal scroller
  useEffect(() => {
    const container = scrollerRef.current;
    const pill = pillRefs.current.get(Number(selectedMatchday));
    if (!container || !pill) return;

    const containerRect = container.getBoundingClientRect();
    const pillRect = pill.getBoundingClientRect();
    const rawTargetLeft =
      container.scrollLeft +
      (pillRect.left - containerRect.left) -
      container.clientWidth / 2 +
      pillRect.width / 2;
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScrollLeft, rawTargetLeft));

    container.scrollTo({
      left: targetLeft,
      behavior: userInteracted ? 'smooth' : 'auto',
    });
  }, [selectedMatchday, availableMatchdays, userInteracted]);

  const gameweekMatches = useMemo(() => {
    return matches.filter((m) => Number(m.matchday) === Number(selectedMatchday));
  }, [matches, selectedMatchday]);

  const allExpanded =
    gameweekMatches.length > 0 && gameweekMatches.every((m) => expandedIds.has(m.id));

  const toggleExpandOne = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(gameweekMatches.map((m) => m.id)));
    }
  };

  const handleSelectMatchday = (gw: number) => {
    setUserInteracted(true);
    setSelectedMatchday(gw);
    setExpandedIds(new Set());
  };

  return (
    <div className="space-y-6">
      {/* Horizontal Gameweek Scroller (GW 1 - 38) */}
      <section
        aria-label="Gameweek selector"
        className="rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-black/80 dark:shadow-none"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200">
            Select Matchweek ({season})
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSelectMatchday(defaultMatchday)}
              className="cursor-pointer font-semibold text-brand-green-day hover:text-[#008C3A] transition-colors dark:text-brand-green dark:hover:text-emerald-300"
            >
              Jump to Active Round (GW {defaultMatchday}) →
            </button>
            {gameweekMatches.length > 0 && (
              <button
                type="button"
                onClick={handleToggleExpandAll}
                className="cursor-pointer rounded-lg border border-slate-300/80 bg-slate-100/90 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200/80 transition-colors dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}
          </div>
        </div>

        <div
          ref={scrollerRef}
          className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-800"
        >
          {availableMatchdays.map((gw) => {
            const isSelected = Number(selectedMatchday) === Number(gw);
            const isActiveDefault = Number(gw) === Number(defaultMatchday);

            return (
              <button
                key={gw}
                ref={(el) => {
                  if (el) {
                    pillRefs.current.set(Number(gw), el);
                  } else {
                    pillRefs.current.delete(Number(gw));
                  }
                }}
                type="button"
                onClick={() => handleSelectMatchday(gw)}
                aria-pressed={isSelected}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-brand-green-day text-white shadow-md shadow-brand-green-day/20 dark:bg-emerald-500 dark:text-neutral-950'
                    : isActiveDefault
                      ? 'border border-brand-green-day/60 bg-white text-brand-green-day hover:bg-emerald-50 dark:border-emerald-500/50 dark:bg-brand-stadium dark:text-emerald-300 dark:hover:bg-slate-800'
                      : 'border border-slate-300/80 bg-slate-50/90 text-slate-700 hover:bg-white hover:text-slate-950 dark:border-slate-800 dark:bg-brand-stadium/60 dark:text-slate-300 dark:hover:bg-brand-stadium dark:hover:text-white'
                }`}
              >
                <span>GW {gw}</span>
                {isActiveDefault && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected
                        ? 'bg-white dark:bg-neutral-950'
                        : 'bg-brand-green-day dark:bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Fixture Accordion List */}
      {gameweekMatches.length === 0 ? (
        <div className="rounded-2xl border border-slate-300/80 bg-white/95 p-10 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-brand-black/80 dark:text-slate-400">
          No fixtures found for Gameweek {selectedMatchday}.
        </div>
      ) : (
        <div className="space-y-3">
          {gameweekMatches.map((match) => {
            const isExpanded = expandedIds.has(match.id);
            const isPlayed =
              match.home_score !== null &&
              match.away_score !== null &&
              (match.status === 'FINISHED' ||
                match.status === 'LIVE' ||
                match.status === 'IN_PLAY' ||
                match.status === 'PAUSED');

            const htDisplay =
              match.half_time_home_score !== null && match.half_time_away_score !== null
                ? `HT ${match.half_time_home_score}–${match.half_time_away_score}`
                : null;

            return (
              <div
                key={match.id}
                className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] transition-colors dark:border-slate-800/90 dark:bg-brand-black/85 dark:shadow-none"
              >
                {/* Scannable Accordion Trigger Row */}
                <button
                  type="button"
                  onClick={() => toggleExpandOne(match.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/90 sm:px-5 dark:hover:bg-brand-stadium/60"
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 sm:gap-4">
                    {/* Home */}
                    <div className="flex min-w-[125px] flex-1 items-center justify-end gap-2 text-right">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {match.home.team.short_name}
                      </span>
                      <GenericTeamCrest
                        team={{
                          id: match.home.team.id,
                          name: match.home.team.name,
                          tla: match.home.team.tla,
                        }}
                        size={26}
                      />
                    </div>

                    {/* Score / vs */}
                    <div className="flex flex-col items-center justify-center px-1">
                      <span className="rounded-lg border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-black tabular-nums text-slate-900 dark:border-slate-700 dark:bg-brand-stadium dark:text-white">
                        {isPlayed ? `${match.home_score} – ${match.away_score}` : 'vs'}
                      </span>
                      {htDisplay && (
                        <span className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {htDisplay}
                        </span>
                      )}
                    </div>

                    {/* Away */}
                    <div className="flex min-w-[125px] flex-1 items-center gap-2">
                      <GenericTeamCrest
                        team={{
                          id: match.away.team.id,
                          name: match.away.team.name,
                          tla: match.away.team.tla,
                        }}
                        size={26}
                      />
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {match.away.team.short_name}
                      </span>
                    </div>
                  </div>

                  {/* Right Status, Kickoff & Chevron */}
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
                      {formatShortKickoff(match.kickoff)}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${getRowStatusClasses(
                        match.status
                      )}`}
                    >
                      {match.status}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-300/80 text-xs font-bold text-slate-600 transition-transform dark:border-slate-700 dark:text-slate-300 ${
                        isExpanded ? 'rotate-180 bg-slate-100 dark:bg-slate-800' : ''
                      }`}
                    >
                      ▾
                    </span>
                  </div>
                </button>

                {/* Expanded Inline Telemetry Card + Detailed Metrics Table */}
                {isExpanded && (
                  <div className="space-y-4 border-t border-slate-200/90 bg-slate-100/60 p-4 sm:p-5 dark:border-slate-800/80 dark:bg-brand-black/60">
                    <MatchTelemetryCard match={match} />
                    <MatchMetricsTable match={match} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MatchesExplorerClient;
