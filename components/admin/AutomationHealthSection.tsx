import React from 'react';
import type { ScheduledRunSummary } from '@/lib/admin/cronSchedule';
import type { GitHubRunsResult, GitHubWorkflowRun } from '@/lib/admin/github';

interface AutomationHealthSectionProps {
  scheduledRuns: ScheduledRunSummary[];
  githubRuns: GitHubRunsResult;
}

function getRunBadgeClasses(
  status: string | null,
  conclusion: string | null
): { label: string; className: string } {
  const normalizedStatus = (status ?? '').toLowerCase();
  const normalizedConclusion = (conclusion ?? '').toLowerCase();

  if (normalizedStatus === 'in_progress') {
    return {
      label: 'in_progress',
      className:
        'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700/70 dark:bg-sky-950/60 dark:text-sky-200',
    };
  }
  if (normalizedStatus === 'queued' || normalizedStatus === 'waiting') {
    return {
      label: normalizedStatus,
      className:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200',
    };
  }

  switch (normalizedConclusion) {
    case 'success':
      return {
        label: 'success',
        className:
          'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200',
      };
    case 'failure':
    case 'timed_out':
    case 'action_required':
      return {
        label: normalizedConclusion,
        className:
          'border-red-300 bg-red-50 text-red-900 dark:border-red-700/70 dark:bg-red-950/60 dark:text-red-200',
      };
    case 'cancelled':
    case 'skipped':
      return {
        label: normalizedConclusion,
        className:
          'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
      };
    default:
      return {
        label: normalizedConclusion || normalizedStatus || 'unknown',
        className:
          'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
      };
  }
}

function formatIsoUtc(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function renderRunsTable(runs: GitHubWorkflowRun[]) {
  if (runs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
        No workflow runs returned by GitHub Actions for this repository.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-300/80 dark:border-slate-700/80">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
        <thead className="bg-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <tr>
            <th scope="col" className="px-3 py-2.5">
              Workflow
            </th>
            <th scope="col" className="px-3 py-2.5">
              Trigger
            </th>
            <th scope="col" className="px-3 py-2.5">
              Status
            </th>
            <th scope="col" className="px-3 py-2.5">
              Started (UTC)
            </th>
            <th scope="col" className="px-3 py-2.5">
              Duration
            </th>
            <th scope="col" className="px-3 py-2.5 text-right">
              Logs
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-950/60">
          {runs.map((run) => {
            const badge = getRunBadgeClasses(run.status, run.conclusion);
            return (
              <tr
                key={run.id}
                className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
              >
                <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                  {run.name}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {run.event}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {formatIsoUtc(run.runStartedAt)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {run.durationLabel}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  <a
                    href={run.htmlUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-semibold text-sky-700 underline decoration-sky-700/40 underline-offset-2 hover:text-sky-900 dark:text-sky-300 dark:decoration-sky-300/40 dark:hover:text-sky-200"
                  >
                    View logs
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AutomationHealthSection({
  scheduledRuns,
  githubRuns,
}: AutomationHealthSectionProps) {
  return (
    <section
      aria-labelledby="section-automation-health"
      className="space-y-4 rounded-xl border border-slate-300/80 bg-white/95 p-4 shadow-sm sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/80"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="section-automation-health"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            1. Automation Health
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Active GitHub Actions cron schedules and the latest 15 workflow runs
            (read-only).
          </p>
        </div>
        {githubRuns.status === 'ok' ? (
          <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {githubRuns.repo}
          </span>
        ) : null}
      </div>

      {/* Next Scheduled Run Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {scheduledRuns.map((item) => (
          <article
            key={item.id}
            className="rounded-lg border border-slate-200 bg-slate-50/90 p-3.5 dark:border-slate-700/80 dark:bg-slate-950/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Next Scheduled Run
                </p>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {item.workflowName}
                </h3>
              </div>
              {item.countdown ? (
                <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200">
                  {item.countdown}
                </span>
              ) : null}
            </div>

            <dl className="mt-2.5 grid gap-1.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <dt className="text-slate-600 dark:text-slate-400">UTC</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {item.nextRunUtc ?? 'Unavailable'}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <dt className="text-slate-600 dark:text-slate-400">
                  UK (Europe/London)
                </dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {item.nextRunUk ?? 'Unavailable'}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-slate-200 pt-1.5 dark:border-slate-800">
                <dt className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  {item.filename}
                </dt>
                <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {item.crons.join(' | ')}
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      {/* Recent Runs Table or Fallback */}
      {githubRuns.status === 'ok' ? (
        renderRunsTable(githubRuns.runs)
      ) : githubRuns.status === 'unconfigured' ? (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <p className="font-semibold">
            GitHub Actions run history is not configured yet.
          </p>
          <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">
            Set the following server-only environment variables in{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/60">
              .env.local
            </code>{' '}
            and Vercel (fine-grained PAT with <strong>Actions: Read-only</strong>):{' '}
            <span className="font-mono font-semibold">
              {githubRuns.missingVars.join(', ')}
            </span>
            .
          </p>
        </div>
      ) : (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-100"
        >
          <p className="font-semibold">
            Unable to fetch GitHub Actions runs
            {githubRuns.httpStatus ? ` (HTTP ${githubRuns.httpStatus})` : ''}.
          </p>
          <p className="mt-1 text-xs">{githubRuns.message}</p>
        </div>
      )}
    </section>
  );
}
