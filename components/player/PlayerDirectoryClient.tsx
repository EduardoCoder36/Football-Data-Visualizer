'use client';

import React, { useState, useMemo, useId, useEffect } from 'react';
import Link from 'next/link';
import {
  PlayerListItem,
  PlayerTeamInfo,
  PlayerPosition,
} from '@/lib/queries/players';
import GenericTeamCrest, { getClubCrestStyle } from '@/components/analytics/GenericTeamCrest';
import { RegenAvatar } from './RegenAvatar';
import { getFmBadgeClasses } from '@/lib/utils/fmRating';

export interface PlayerDirectoryClientProps {
  initialPlayers: PlayerListItem[];
  teams: PlayerTeamInfo[];
  initialSearch?: string;
  initialPosition?: string;
  initialTeamId?: number | null;
}

const POSITION_TABS: Array<{ id: 'ALL' | PlayerPosition; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'GKP', label: 'GKP' },
  { id: 'DEF', label: 'DEF' },
  { id: 'MID', label: 'MID' },
  { id: 'FWD', label: 'FWD' },
];

const POSITION_BADGE_CLASSES: Record<PlayerPosition, string> = {
  GKP: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
  DEF: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300',
  MID: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
  FWD: 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
};

const PAGE_SIZE = 36;

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Ø/g, 'O')
    .replace(/ø/g, 'o')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .replace(/Ł/g, 'L')
    .replace(/ł/g, 'l')
    .toLowerCase()
    .trim();
}

export const PlayerDirectoryClient: React.FC<PlayerDirectoryClientProps> = ({
  initialPlayers,
  teams,
  initialSearch = '',
  initialPosition = 'ALL',
  initialTeamId = null,
}) => {
  const searchInputId = useId();
  const teamSelectId = useId();

  const [search, setSearch] = useState<string>(initialSearch);
  const [position, setPosition] = useState<string>(
    (initialPosition || 'ALL').toUpperCase()
  );
  const [selectedClub, setSelectedClub] = useState<string>(
    initialTeamId ? String(initialTeamId) : 'ALL'
  );
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    setSearch(initialSearch || '');
  }, [initialSearch]);

  useEffect(() => {
    setPosition((initialPosition || 'ALL').toUpperCase());
  }, [initialPosition]);

  useEffect(() => {
    setSelectedClub(initialTeamId ? String(initialTeamId) : 'ALL');
  }, [initialTeamId]);

  const activeSelectedTeam = useMemo(() => {
    if (selectedClub === 'ALL') return null;
    return teams.find((t) => String(t.id) === selectedClub) || null;
  }, [teams, selectedClub]);

  const filteredPlayers = useMemo(() => {
    const query = normalizeText(search);
    const pos = position !== 'ALL' ? position : null;
    const tId = selectedClub !== 'ALL' ? Number(selectedClub) : null;

    return initialPlayers.filter((player) => {
      if (pos && player.primary_position !== pos) {
        return false;
      }
      if (tId !== null && Number(player.team_id) !== tId) {
        return false;
      }
      if (query) {
        const webNorm = normalizeText(player.web_name || '');
        const fullNorm = normalizeText(player.full_name || '');
        const teamNorm = normalizeText(player.team?.short_name || player.team?.name || '');
        const tlaNorm = normalizeText(player.team?.tla || '');
        if (
          !webNorm.includes(query) &&
          !fullNorm.includes(query) &&
          !teamNorm.includes(query) &&
          !tlaNorm.includes(query)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [initialPlayers, search, position, selectedClub]);

  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPlayers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPlayers.slice(start, start + PAGE_SIZE);
  }, [filteredPlayers, safePage]);

  const handleClearFilters = () => {
    setSearch('');
    setPosition('ALL');
    setSelectedClub('ALL');
    setPage(1);
  };

  return (
    <div>
      {/* Search & Filter Controls */}
      <div
        role="search"
        aria-label="Player directory filters"
        className="mb-8 rounded-2xl border border-slate-300/80 bg-white/95 p-4 sm:p-5 backdrop-blur-md shadow-sm shadow-slate-900/[0.04] dark:border-zinc-800/90 dark:bg-zinc-900/60 dark:shadow-lg"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          {/* Text Search Input */}
          <div className="flex-1">
            <label
              htmlFor={searchInputId}
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400"
            >
              Search Player or Club
            </label>
            <div className="relative">
              <input
                id={searchInputId}
                name="search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search Haaland, Saka, Ødegaard, Arsenal..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/80 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-brand-green-day focus:outline-none focus:ring-2 focus:ring-brand-green-day/25 dark:border-zinc-700/80 dark:bg-zinc-950/80 dark:text-white dark:placeholder-zinc-500 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/30"
              />
            </div>
          </div>

          {/* Positional Cohort Tabs */}
          <div>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Position Cohort
            </span>
            <div
              role="group"
              aria-label="Filter by player position"
              className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-zinc-800 dark:bg-zinc-950/90"
            >
              {POSITION_TABS.map((tab) => {
                const isActive = position === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPosition(tab.id);
                      setPage(1);
                    }}
                    aria-pressed={isActive}
                    className={`cursor-pointer rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-brand-green-day text-white shadow-sm shadow-brand-green-day/25 dark:bg-emerald-500 dark:text-neutral-950 dark:shadow-emerald-500/30'
                        : 'text-slate-600 hover:bg-white hover:text-slate-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Club Filter Select with Active Custom Club Crest */}
          <div className="sm:w-64">
            <label
              htmlFor={teamSelectId}
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400"
            >
              Premier League Club
            </label>
            <div className="flex items-center gap-2">
              {activeSelectedTeam && (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 p-1 dark:border-zinc-700/80 dark:bg-zinc-950/90">
                  <GenericTeamCrest
                    team={{
                      id: activeSelectedTeam.id,
                      name: activeSelectedTeam.name,
                      tla: activeSelectedTeam.tla,
                    }}
                    size={28}
                  />
                </div>
              )}
              <select
                id={teamSelectId}
                name="teamId"
                value={selectedClub}
                onChange={(e) => {
                  setSelectedClub(e.target.value);
                  setPage(1);
                }}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-brand-green-day focus:outline-none focus:ring-2 focus:ring-brand-green-day/25 dark:border-zinc-700/80 dark:bg-zinc-950/80 dark:text-white dark:focus:border-emerald-500 dark:focus:ring-emerald-500/30"
              >
                <option value="ALL">All Clubs ({teams.length})</option>
                {teams.map((team) => (
                  <option key={team.id} value={String(team.id)}>
                    {team.short_name} ({team.tla})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Scrollable Custom Club Badge Strip */}
        <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-zinc-800/80">
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-400">
            <span className="font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Filter by Club Crest
            </span>
            {activeSelectedTeam && (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Active: {activeSelectedTeam.short_name} ({activeSelectedTeam.tla})
              </span>
            )}
          </div>
          <div
            role="group"
            aria-label="Filter players by club crest"
            className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-zinc-800"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedClub('ALL');
                setPage(1);
              }}
              aria-pressed={selectedClub === 'ALL'}
              className={`cursor-pointer flex shrink-0 flex-col items-center justify-center rounded-xl border px-3 py-1.5 transition-all ${
                selectedClub === 'ALL'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
              }`}
            >
              <span className="flex h-7 items-center font-mono text-xs font-black">ALL</span>
              <span className="font-mono text-[10px] font-bold">CLUBS</span>
            </button>

            {teams.map((team) => {
              const isSelected = selectedClub === String(team.id);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => {
                    setSelectedClub(isSelected ? 'ALL' : String(team.id));
                    setPage(1);
                  }}
                  aria-pressed={isSelected}
                  title={`${team.name} (${team.tla})`}
                  className={`cursor-pointer flex shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 transition-all ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500/40 scale-105 shadow-md dark:bg-zinc-800/90 dark:ring-emerald-500/50'
                      : 'border-slate-200 bg-slate-50/80 opacity-85 hover:opacity-100 hover:border-slate-300 hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:opacity-75 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
                  }`}
                >
                  <GenericTeamCrest
                    team={{ id: team.id, name: team.name, tla: team.tla }}
                    size={28}
                  />
                  <span className="mt-1 font-mono text-[10px] font-bold tracking-wider text-slate-700 dark:text-zinc-200">
                    {team.tla}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Filter Summary Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-zinc-800/80 dark:text-zinc-400">
          <div>
            Showing{' '}
            <span className="font-mono font-bold text-slate-900 dark:text-white">{paginatedPlayers.length}</span> of{' '}
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {filteredPlayers.length}
            </span>{' '}
            players • Sorted by <span className="font-semibold text-slate-800 dark:text-zinc-200">Overall Rating</span>
          </div>

          {(search || position !== 'ALL' || selectedClub !== 'ALL') && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="cursor-pointer font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 dark:text-emerald-400 dark:hover:text-emerald-300"
            >
              Reset all filters
            </button>
          )}
        </div>
      </div>

      {/* Player Cards Grid */}
      {paginatedPlayers.length === 0 ? (
        <div className="rounded-2xl border border-slate-300/80 bg-white/95 p-12 text-center shadow-sm dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:shadow-none">
          <p className="text-base font-semibold text-slate-800 dark:text-zinc-300">
            No players matched your current search or filter criteria.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
            Try clearing the search query or switching positional cohorts.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="mt-4 cursor-pointer inline-flex items-center rounded-xl bg-brand-green-day px-4 py-2 text-xs font-black text-white hover:bg-[#00943D] transition-colors dark:bg-emerald-500 dark:text-neutral-950 dark:hover:bg-emerald-400"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {paginatedPlayers.map((player) => {
            const posClasses =
              POSITION_BADGE_CLASSES[player.primary_position] || POSITION_BADGE_CLASSES.MID;
            const ovrClasses = getFmBadgeClasses(player.overall_rating);
            const crestStyle = player.team ? getClubCrestStyle(player.team) : null;
            const teamColor = crestStyle?.primary || player.team?.primary_color || '#10b981';

            return (
              <Link
                key={player.id}
                href={`/players/${player.id}`}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-green-day/60 hover:bg-white hover:shadow-md hover:shadow-slate-900/[0.08] dark:border-zinc-800/90 dark:bg-zinc-900/60 dark:shadow-none dark:hover:border-emerald-500/50 dark:hover:bg-zinc-900/90 dark:hover:shadow-xl dark:hover:shadow-emerald-950/20"
              >
                {/* Top Row: Avatar + Name + Custom Club Crest + Overall Pill */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <RegenAvatar
                      fplId={player.fpl_id}
                      faceSeed={player.face_seed || player.web_name || 'player'}
                      fallbackName={player.web_name}
                      size={56}
                      alt={`${player.web_name} avatar`}
                      team={player.team}
                      teamColor={teamColor}
                      showClubBadge
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900 group-hover:text-brand-green-day transition-colors dark:text-white dark:group-hover:text-emerald-300">
                        {player.web_name}
                      </h2>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        {player.team && (
                          <GenericTeamCrest
                            team={{
                              id: player.team.id,
                              name: player.team.name,
                              tla: player.team.tla,
                            }}
                            size={16}
                          />
                        )}
                        <p className="truncate text-xs text-slate-600 dark:text-zinc-400">
                          {player.team?.short_name || 'Premier League'}
                        </p>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${posClasses}`}
                        >
                          {player.primary_position}
                        </span>
                        {player.is_injured && (
                          <span
                            title={player.news || 'Injured / Doubtful'}
                            className="inline-flex items-center rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-300"
                          >
                            INJ
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Overall Rating Pill */}
                  <div className="flex flex-col items-end shrink-0">
                    <span
                      className={`inline-flex h-10 w-11 items-center justify-center rounded-xl font-mono text-base tabular-nums shadow-sm ${ovrClasses}`}
                    >
                      {player.overall_rating}
                    </span>
                    <span className="mt-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                      OVR
                    </span>
                  </div>
                </div>

                {/* Bottom Footer Bar: FPL Price & Sample Minutes */}
                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-zinc-800/80">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-200">
                      {player.fpl_cost !== null ? `£${player.fpl_cost.toFixed(1)}m` : '—'}
                    </span>
                    <span className="text-slate-300 dark:text-zinc-600">•</span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                      {player.sample_minutes} mins
                    </span>
                  </div>

                  <span className="font-mono text-[11px] font-bold text-emerald-700 opacity-85 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all dark:text-emerald-400 dark:opacity-80">
                    Scout →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <nav
          aria-label="Player directory pagination"
          className="mt-8 flex items-center justify-between rounded-2xl border border-slate-300/80 bg-white/95 px-4 py-3 text-xs shadow-sm shadow-slate-900/[0.04] dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:shadow-none"
        >
          <span className="font-mono text-slate-600 dark:text-zinc-400">
            Page <strong className="text-slate-900 dark:text-white">{safePage}</strong> of{' '}
            <strong className="text-slate-900 dark:text-white">{totalPages}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Next →
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};

export default PlayerDirectoryClient;
