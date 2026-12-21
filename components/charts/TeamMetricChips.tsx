import React from 'react';
import { TEAM_METRIC_CHIPS, TeamMetricKey } from '../../services/teamMetricsService';

interface TeamMetricChipsProps {
  activeKeys: TeamMetricKey[];
  onToggleKey: (key: TeamMetricKey) => void;
  isDark?: boolean;
}

const LIGHT_MODE_CHIP_COLORS: Partial<Record<TeamMetricKey, string>> = {
  cum_xg: '#047857',
  cum_axg: '#be123c',
  cum_goals: '#0369a1',
  cum_conceded: '#b45309',
  cum_points: '#6d28d9',
  cum_shots_total: '#334155',
  cum_shots_on_target: '#0e7490',
  cum_corners: '#a16207',
  cum_fouls: '#7e22ce',
};

export function getAccessibleChipColor(
  key: TeamMetricKey,
  darkColor: string,
  isDark: boolean
): string {
  if (isDark) return darkColor;
  return LIGHT_MODE_CHIP_COLORS[key] ?? darkColor;
}

export const TeamMetricChips: React.FC<TeamMetricChipsProps> = ({
  activeKeys,
  onToggleKey,
  isDark = false,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {TEAM_METRIC_CHIPS.map((chip) => {
        const isActive = activeKeys.includes(chip.key);
        const accentColor = getAccessibleChipColor(chip.key, chip.color, isDark);

        return (
          <button
            key={chip.key}
            onClick={() => onToggleKey(chip.key)}
            type="button"
            aria-pressed={isActive}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
              isActive
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800/90 dark:text-white'
                : 'border-slate-200/90 bg-slate-50/90 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900 dark:border-slate-800 dark:bg-brand-black/60 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
            }`}
            style={{
              borderColor: isActive ? accentColor : undefined,
              boxShadow: isActive ? `0 0 0 1px ${accentColor}30` : undefined,
            }}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full transition-transform duration-150 ${
                isActive ? 'scale-110' : 'opacity-45'
              }`}
              style={{ backgroundColor: accentColor }}
            />
            <span>{chip.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default TeamMetricChips;
