export interface ActiveWorkflowSchedule {
  id: 'sync' | 'update_predictions_v2';
  filename: string;
  workflowName: string;
  crons: readonly string[];
  description: string;
}

export interface ScheduledRunSummary {
  id: ActiveWorkflowSchedule['id'];
  filename: string;
  workflowName: string;
  crons: readonly string[];
  description: string;
  matchedCron: string | null;
  nextRunIso: string | null;
  nextRunUtc: string | null;
  nextRunUk: string | null;
  countdown: string | null;
}

/**
 * Active cron schedules verified against `.github/workflows/sync.yml`
 * and `.github/workflows/update_predictions_v2.yml`.
 */
export const ACTIVE_WORKFLOW_SCHEDULES: readonly ActiveWorkflowSchedule[] = [
  {
    id: 'sync',
    filename: 'sync.yml',
    workflowName: 'Schedule Match Ingestion',
    crons: ['0 23 * * *', '0 13-20 * * 6,0'],
    description: 'Daily 23:00 UTC + hourly Sat/Sun 13:00–20:00 UTC',
  },
  {
    id: 'update_predictions_v2',
    filename: 'update_predictions_v2.yml',
    workflowName: 'Update Predictions V2 (Free Data Contract)',
    crons: ['0 6 * * *', '30 23 * * 0,1,3,6'],
    description: 'Daily 06:00 UTC + Sun/Mon/Wed/Sat 23:30 UTC',
  },
] as const;

function expandCronField(
  field: string,
  min: number,
  max: number
): Set<number> | null {
  const values = new Set<number>();
  const parts = field.split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) return null;

    if (part === '*') {
      for (let i = min; i <= max; i += 1) values.add(i);
      continue;
    }

    const stepSplit = part.split('/');
    if (stepSplit.length > 2) return null;
    const rangeExpr = stepSplit[0];
    const step = stepSplit[1] ? Number(stepSplit[1]) : 1;
    if (!Number.isInteger(step) || step <= 0) return null;

    let start = min;
    let end = max;

    if (rangeExpr !== '*') {
      const rangeParts = rangeExpr.split('-');
      if (rangeParts.length === 1) {
        const single = Number(rangeParts[0]);
        if (!Number.isInteger(single)) return null;
        start = single;
        end = single;
      } else if (rangeParts.length === 2) {
        start = Number(rangeParts[0]);
        end = Number(rangeParts[1]);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
          return null;
        }
      } else {
        return null;
      }
    }

    if (start < min || end > max) return null;
    for (let i = start; i <= end; i += step) {
      values.add(i);
    }
  }

  return values.size > 0 ? values : null;
}

interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

function parseCronExpression(expr: string): ParsedCron | null {
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) return null;

  const [minField, hourField, domField, monthField, dowField] = fields;
  const minutes = expandCronField(minField, 0, 59);
  const hours = expandCronField(hourField, 0, 23);
  const daysOfMonth = expandCronField(domField, 1, 31);
  const months = expandCronField(monthField, 1, 12);
  // Normalize 7 -> 0 if ever present
  const normalizedDowField = dowField.replace(/\b7\b/g, '0');
  const daysOfWeek = expandCronField(normalizedDowField, 0, 6);

  if (!minutes || !hours || !daysOfMonth || !months || !daysOfWeek) {
    return null;
  }

  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    domWildcard: domField === '*',
    dowWildcard: dowField === '*',
  };
}

function matchesCron(parsed: ParsedCron, date: Date): boolean {
  const month = date.getUTCMonth() + 1;
  if (!parsed.months.has(month)) return false;

  const domMatch = parsed.daysOfMonth.has(date.getUTCDate());
  const dowMatch = parsed.daysOfWeek.has(date.getUTCDay());

  // Standard cron semantics: when both DOM and DOW are restricted, either matches.
  const dayMatches =
    parsed.domWildcard && parsed.dowWildcard
      ? true
      : parsed.domWildcard
        ? dowMatch
        : parsed.dowWildcard
          ? domMatch
          : domMatch || dowMatch;

  if (!dayMatches) return false;
  if (!parsed.hours.has(date.getUTCHours())) return false;
  if (!parsed.minutes.has(date.getUTCMinutes())) return false;

  return true;
}

export function getNextRunForCron(expr: string, fromDate: Date): Date | null {
  const parsed = parseCronExpression(expr);
  if (!parsed) return null;

  const cursor = new Date(fromDate.getTime());
  cursor.setUTCSeconds(0, 0);
  // Advance to the next full minute strictly after `fromDate`
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

  const maxIterations = 60 * 24 * 14; // Search up to 14 days ahead
  for (let i = 0; i < maxIterations; i += 1) {
    if (matchesCron(parsed, cursor)) {
      return cursor;
    }

    const hour = cursor.getUTCHours();
    if (!parsed.hours.has(hour)) {
      cursor.setUTCHours(hour + 1, 0, 0, 0);
      continue;
    }

    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }

  return null;
}

export function formatUtcTimestamp(date: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted} UTC`;
}

export function formatUkTimestamp(date: Date): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(date);
  return formatted;
}

export function formatRelativeCountdown(target: Date, now: Date): string {
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return 'due now';

  const totalMinutes = Math.ceil(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `in ${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

export function computeNextScheduledRuns(
  now: Date = new Date()
): ScheduledRunSummary[] {
  return ACTIVE_WORKFLOW_SCHEDULES.map((workflow) => {
    let earliest: Date | null = null;
    let matchedCron: string | null = null;

    for (const cron of workflow.crons) {
      const candidate = getNextRunForCron(cron, now);
      if (candidate && (!earliest || candidate.getTime() < earliest.getTime())) {
        earliest = candidate;
        matchedCron = cron;
      }
    }

    return {
      id: workflow.id,
      filename: workflow.filename,
      workflowName: workflow.workflowName,
      crons: workflow.crons,
      description: workflow.description,
      matchedCron,
      nextRunIso: earliest ? earliest.toISOString() : null,
      nextRunUtc: earliest ? formatUtcTimestamp(earliest) : null,
      nextRunUk: earliest ? formatUkTimestamp(earliest) : null,
      countdown: earliest ? formatRelativeCountdown(earliest, now) : null,
    };
  });
}
