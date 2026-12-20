import { createServerSupabaseClient } from '@/lib/supabase/server';

export const ADMIN_SNAPSHOT_TABLE_CONFIG = [
  {
    table: 'fixtures',
    label: 'fixtures',
    recencyColumn: 'created_at',
    description:
      'Latest 10 FINISHED / IN_PLAY / PAUSED matches ordered by kickoff DESC (falls back to created_at DESC if empty).',
  },
  {
    table: 'match_predictions_v2',
    label: 'match_predictions_v2',
    recencyColumn: 'updated_at',
    description: 'Latest 10 V2 prediction rows ordered by updated_at DESC.',
  },
  {
    table: 'team_tactical_profiles_v2',
    label: 'team_tactical_profiles_v2',
    recencyColumn: 'updated_at',
    description: 'Latest 10 tactical profile rows ordered by updated_at DESC.',
  },
  {
    table: 'team_availability_snapshots',
    label: 'team_availability_snapshots',
    recencyColumn: 'synced_at',
    description: 'Latest 10 squad availability snapshots ordered by synced_at DESC.',
  },
  {
    table: 'match_raw_stats',
    label: 'match_raw_stats',
    recencyColumn: 'synced_at',
    description: 'Latest 10 raw match stats rows ordered by synced_at DESC.',
  },
] as const;

export type AllowedSnapshotTable =
  (typeof ADMIN_SNAPSHOT_TABLE_CONFIG)[number]['table'];

export type SnapshotCellValue =
  | string
  | number
  | boolean
  | null
  | Record<string, unknown>
  | unknown[];

export interface TableSnapshotResult {
  table: AllowedSnapshotTable;
  label: string;
  description: string;
  orderedBy: string;
  freshnessColumn: string;
  freshnessTimestamp: string | null;
  totalCount: number | null;
  columns: string[];
  rows: Record<string, SnapshotCellValue>[];
  usedFallback?: boolean;
  error: string | null;
}

const FIXTURE_ACTIVE_OR_FINISHED_STATUSES = [
  'FINISHED',
  'IN_PLAY',
  'PAUSED',
] as const;

function extractTimestamp(
  row: Record<string, SnapshotCellValue> | undefined,
  column: string
): string | null {
  if (!row) return null;
  const val = row[column];
  return typeof val === 'string' && val.trim().length > 0 ? val : null;
}

/**
 * Queries total row count and latest 10 rows for every table in the strict
 * hardcoded 5-table allowlist. Accepts zero table/column input from clients.
 */
export async function fetchAllTableSnapshots(): Promise<TableSnapshotResult[]> {
  const supabase = await createServerSupabaseClient();

  const results = await Promise.all(
    ADMIN_SNAPSHOT_TABLE_CONFIG.map(async (config): Promise<TableSnapshotResult> => {
      try {
        const countRes = await supabase
          .from(config.table)
          .select('*', { count: 'exact', head: true });

        if (countRes.error) {
          return {
            table: config.table,
            label: config.label,
            description: config.description,
            orderedBy:
              config.table === 'fixtures'
                ? 'kickoff DESC'
                : `${config.recencyColumn} DESC`,
            freshnessColumn:
              config.table === 'fixtures' ? 'kickoff' : config.recencyColumn,
            freshnessTimestamp: null,
            totalCount: null,
            columns: [],
            rows: [],
            error: countRes.error.message,
          };
        }

        const totalCount =
          typeof countRes.count === 'number' ? countRes.count : null;

        if (config.table === 'fixtures') {
          const activeRes = await supabase
            .from('fixtures')
            .select('*')
            .in('status', [...FIXTURE_ACTIVE_OR_FINISHED_STATUSES])
            .order('kickoff', { ascending: false })
            .limit(10);

          if (activeRes.error) {
            return {
              table: config.table,
              label: config.label,
              description: config.description,
              orderedBy: 'kickoff DESC (FINISHED/IN_PLAY/PAUSED)',
              freshnessColumn: 'kickoff',
              freshnessTimestamp: null,
              totalCount,
              columns: [],
              rows: [],
              error: activeRes.error.message,
            };
          }

          if (Array.isArray(activeRes.data) && activeRes.data.length > 0) {
            const rows = activeRes.data as Record<string, SnapshotCellValue>[];
            return {
              table: config.table,
              label: config.label,
              description: config.description,
              orderedBy: 'kickoff DESC (FINISHED/IN_PLAY/PAUSED)',
              freshnessColumn: 'kickoff',
              freshnessTimestamp: extractTimestamp(rows[0], 'kickoff'),
              totalCount,
              columns: Object.keys(rows[0]),
              rows,
              usedFallback: false,
              error: null,
            };
          }

          // Fallback when no FINISHED/IN_PLAY/PAUSED fixtures exist
          const fallbackRes = await supabase
            .from('fixtures')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(10);

          if (fallbackRes.error) {
            return {
              table: config.table,
              label: config.label,
              description: config.description,
              orderedBy: 'created_at DESC (fallback)',
              freshnessColumn: 'created_at',
              freshnessTimestamp: null,
              totalCount,
              columns: [],
              rows: [],
              usedFallback: true,
              error: fallbackRes.error.message,
            };
          }

          const fallbackRows = (fallbackRes.data ?? []) as Record<
            string,
            SnapshotCellValue
          >[];

          return {
            table: config.table,
            label: config.label,
            description: config.description,
            orderedBy: 'created_at DESC (fallback)',
            freshnessColumn: 'created_at',
            freshnessTimestamp: extractTimestamp(fallbackRows[0], 'created_at'),
            totalCount,
            columns: fallbackRows.length > 0 ? Object.keys(fallbackRows[0]) : [],
            rows: fallbackRows,
            usedFallback: true,
            error: null,
          };
        }

        const rowsRes = await supabase
          .from(config.table)
          .select('*')
          .order(config.recencyColumn, { ascending: false })
          .limit(10);

        if (rowsRes.error) {
          return {
            table: config.table,
            label: config.label,
            description: config.description,
            orderedBy: `${config.recencyColumn} DESC`,
            freshnessColumn: config.recencyColumn,
            freshnessTimestamp: null,
            totalCount,
            columns: [],
            rows: [],
            error: rowsRes.error.message,
          };
        }

        const rows = (rowsRes.data ?? []) as Record<string, SnapshotCellValue>[];

        return {
          table: config.table,
          label: config.label,
          description: config.description,
          orderedBy: `${config.recencyColumn} DESC`,
          freshnessColumn: config.recencyColumn,
          freshnessTimestamp: extractTimestamp(rows[0], config.recencyColumn),
          totalCount,
          columns: rows.length > 0 ? Object.keys(rows[0]) : [],
          rows,
          error: null,
        };
      } catch (err) {
        return {
          table: config.table,
          label: config.label,
          description: config.description,
          orderedBy:
            config.table === 'fixtures'
              ? 'kickoff DESC'
              : `${config.recencyColumn} DESC`,
          freshnessColumn:
            config.table === 'fixtures' ? 'kickoff' : config.recencyColumn,
          freshnessTimestamp: null,
          totalCount: null,
          columns: [],
          rows: [],
          error:
            err instanceof Error ? err.message : 'Unexpected query failure.',
        };
      }
    })
  );

  return results;
}
