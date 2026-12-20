'use client';

import React, { useMemo, useState } from 'react';
import type {
  AllowedSnapshotTable,
  SnapshotCellValue,
  TableSnapshotResult,
} from '@/lib/admin/dbSnapshots';

interface DatabaseSnapshotsSectionProps {
  snapshots: TableSnapshotResult[];
}

function formatFreshness(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function formatCellValue(value: SnapshotCellValue): {
  display: string;
  full: string;
  isMuted: boolean;
} {
  if (value === null || value === undefined) {
    return { display: 'null', full: 'null', isMuted: true };
  }
  if (typeof value === 'boolean') {
    return { display: String(value), full: String(value), isMuted: false };
  }
  if (typeof value === 'number') {
    const text = Number.isInteger(value) ? String(value) : value.toFixed(4).replace(/\.?0+$/, '');
    return { display: text, full: String(value), isMuted: false };
  }
  if (typeof value === 'object') {
    const raw = JSON.stringify(value);
    const short = raw.length > 48 ? `${raw.slice(0, 48)}…` : raw;
    return { display: short, full: raw, isMuted: false };
  }
  const str = String(value);
  const short = str.length > 44 ? `${str.slice(0, 44)}…` : str;
  return { display: short, full: str, isMuted: false };
}

export function DatabaseSnapshotsSection({
  snapshots,
}: DatabaseSnapshotsSectionProps) {
  const [selectedTable, setSelectedTable] = useState<AllowedSnapshotTable>(
    snapshots[0]?.table ?? 'fixtures'
  );

  const active = useMemo(
    () => snapshots.find((s) => s.table === selectedTable) ?? snapshots[0],
    [snapshots, selectedTable]
  );

  return (
    <section
      aria-labelledby="section-db-snapshots"
      className="space-y-4 rounded-xl border border-slate-300/80 bg-white/95 p-4 shadow-sm sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/80"
    >
      <div>
        <h2
          id="section-db-snapshots"
          className="text-base font-bold text-slate-900 dark:text-white"
        >
          2. Database Snapshots (Last 10 Rows)
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Strict hardcoded 5-table allowlist. Queries run server-side with zero
          client-controlled table or column parameters.
        </p>
      </div>

      {/* Table Selector Tabs */}
      <div
        role="tablist"
        aria-label="Allowlisted database tables"
        className="flex flex-wrap gap-1.5"
      >
        {snapshots.map((snapshot) => {
          const isSelected = active?.table === snapshot.table;
          return (
            <button
              key={snapshot.table}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedTable(snapshot.table)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:focus-visible:ring-sky-400 ${
                isSelected
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                  : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <span>{snapshot.label}</span>
              <span
                className={`rounded px-1 py-0.5 text-[10px] ${
                  isSelected
                    ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {snapshot.totalCount !== null ? snapshot.totalCount.toLocaleString() : 'err'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Snapshot Panel */}
      {active ? (
        <div role="tabpanel" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="space-y-0.5">
              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                public.{active.table}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {active.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Rows
                </span>
                <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {active.totalCount !== null
                    ? active.totalCount.toLocaleString()
                    : '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Freshness ({active.freshnessColumn})
                </span>
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {formatFreshness(active.freshnessTimestamp)}
                </p>
              </div>
            </div>
          </div>

          {active.error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-3 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-100"
            >
              <strong>Query error:</strong> {active.error}
            </div>
          ) : active.rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
              No rows found in <code className="font-mono">public.{active.table}</code>.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-300/80 dark:border-slate-700/80">
              <table className="min-w-full divide-y divide-slate-200 text-left text-[11px] dark:divide-slate-800">
                <thead className="bg-slate-100 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  <tr>
                    {active.columns.map((col) => (
                      <th
                        key={col}
                        scope="col"
                        className="whitespace-nowrap px-2.5 py-2"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white font-mono dark:divide-slate-800 dark:bg-slate-950/60">
                  {active.rows.map((row, idx) => {
                    const rowKey =
                      typeof row.id === 'string' || typeof row.id === 'number'
                        ? String(row.id)
                        : `${active.table}-${idx}`;
                    return (
                      <tr
                        key={rowKey}
                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
                      >
                        {active.columns.map((col) => {
                          const cell = formatCellValue(row[col]);
                          return (
                            <td
                              key={col}
                              title={cell.full}
                              className={`whitespace-nowrap px-2.5 py-2 ${
                                cell.isMuted
                                  ? 'italic text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {cell.display}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Sort order: <code className="font-mono">{active.orderedBy}</code>
            {active.usedFallback
              ? ' (no finished/live fixtures matched, showing latest created_at rows)'
              : ''}
            .
          </p>
        </div>
      ) : null}
    </section>
  );
}
