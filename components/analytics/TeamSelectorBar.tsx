import React from "react";
import GenericTeamCrest, { resolveCanonicalTla } from "./GenericTeamCrest";

export interface TeamOption {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  isPromoted: boolean;
}

export interface TeamSelectorBarProps {
  teams: TeamOption[];
  selectedTeamIds: number[];
  onToggleTeam: (teamId: number) => void;
  viewMode?: "comparison" | "team_metrics";
  maxSelectionError?: string | null;
  onDismissError?: () => void;
}

export const TeamSelectorBar: React.FC<TeamSelectorBarProps> = ({
  teams,
  selectedTeamIds,
  onToggleTeam,
  viewMode = "comparison",
  maxSelectionError = null,
  onDismissError,
}) => {
  const isComparison = viewMode === "comparison";

  return (
    <section
      aria-label="Club selector"
      className="min-w-0 max-w-full rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      {/* Status & Inline Validation Bar (Fixed min height to prevent CLS) */}
      <div className="mb-3 flex min-h-[26px] flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-white">
            {isComparison ? "Select Clubs to Compare" : "Select Club"}
          </span>
          <span className="inline-flex items-center rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green">
            {isComparison ? `${selectedTeamIds.length} / 2 selected` : "Single club"}
          </span>
        </div>

        {maxSelectionError ? (
          <div
            role="alert"
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-800 shadow-sm dark:border-rose-500/50 dark:bg-rose-950/80 dark:text-rose-200"
          >
            <span>{maxSelectionError}</span>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="ml-0.5 rounded-full px-1 font-bold text-rose-700 hover:bg-rose-200/60 hover:text-rose-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-800/60 dark:hover:text-white"
                aria-label="Dismiss selection limit message"
              >
                ×
              </button>
            )}
          </div>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 lg:hidden dark:text-slate-400">
              <span>Swipe for all 20 clubs</span>
              <span aria-hidden="true">→</span>
            </span>
            <span className="hidden text-[11px] text-slate-600 lg:inline dark:text-slate-400">
              {isComparison
                ? "Pick up to 2 clubs to compare side-by-side or combined"
                : "Click any badge to switch the active club"}
            </span>
          </>
        )}
      </div>

      {/* Mobile: compact 2-row horizontal scroll strip | Desktop (lg+): non-scrolling 2x10 grid */}
      <div
        data-testid="club-selector-scroll"
        className="sp-thin-scrollbar sp-scroll-fade-x overflow-x-auto pb-2 lg:overflow-visible lg:pb-0"
      >
        <div className="grid w-max grid-flow-col grid-rows-2 auto-cols-[66px] gap-1.5 sm:auto-cols-[74px] sm:gap-2 lg:w-full lg:grid-flow-row lg:grid-rows-none lg:grid-cols-10">
          {teams.map((team) => {
          const isSelected = selectedTeamIds.includes(team.id);
          const isAtCap = isComparison && !isSelected && selectedTeamIds.length >= 2;

          return (
            <button
              key={team.id}
              type="button"
              onClick={() => onToggleTeam(team.id)}
              aria-pressed={isSelected}
              aria-disabled={isAtCap}
              aria-label={`${team.name}${team.isPromoted ? " (Promoted)" : ""}${isSelected ? ", selected" : ""}`}
              title={`${team.name}${team.isPromoted ? " (Promoted)" : ""}`}
              className={`group relative flex flex-col items-center justify-center rounded-xl border px-1 py-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day sm:px-1.5 sm:py-2.5 dark:focus-visible:ring-brand-green ${
                isSelected
                  ? "border-brand-green-day bg-brand-green-day/10 shadow-sm ring-1 ring-brand-green-day/50 dark:border-brand-green dark:bg-brand-green/15 dark:ring-brand-green/50"
                  : isAtCap
                  ? "border-slate-200/70 bg-slate-50/50 opacity-45 hover:opacity-80 dark:border-slate-800/70 dark:bg-brand-black/40"
                  : "border-slate-200/80 bg-white/80 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-brand-black/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
              }`}
            >
              <div className="mb-1 flex items-center justify-center">
                <span className="sm:hidden">
                  <GenericTeamCrest team={team} size={30} />
                </span>
                <span className="hidden sm:inline-flex">
                  <GenericTeamCrest team={team} size={36} />
                </span>
              </div>
              <span
                className={`text-[10px] font-bold tracking-wider sm:text-[11px] ${
                  isSelected
                    ? "text-brand-green-day dark:text-brand-green"
                    : "text-slate-700 group-hover:text-slate-950 dark:text-slate-300 dark:group-hover:text-white"
                }`}
              >
                {resolveCanonicalTla(team)}
              </span>
              {team.isPromoted && (
                <span
                  aria-hidden="true"
                  title="Promoted club"
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:bg-amber-400 dark:ring-brand-stadium"
                />
              )}
            </button>
          );
        })}
        </div>
      </div>
    </section>
  );
};

export default TeamSelectorBar;
