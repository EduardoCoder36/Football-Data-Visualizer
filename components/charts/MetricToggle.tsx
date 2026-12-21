import React from 'react';
import { MetricType } from '../../types/trajectory';

interface MetricToggleProps {
  selectedMetric: MetricType;
  onChange: (metric: MetricType) => void;
}

export const MetricToggle: React.FC<MetricToggleProps> = ({ selectedMetric, onChange }) => {
  const options: { value: MetricType; label: string }[] = [
    { value: 'PTS', label: 'Points' },
    { value: 'GF', label: 'Goals Scored' },
    { value: 'GA', label: 'Goals Conceded' },
  ];

  return (
    <div
      role="group"
      aria-label="Comparison metric"
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-brand-black/80"
    >
      {options.map((opt) => {
        const isActive = selectedMetric === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt.value)}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
              isActive
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-brand-stadium dark:text-white dark:ring-slate-700'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
