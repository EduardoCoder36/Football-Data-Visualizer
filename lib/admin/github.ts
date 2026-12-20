export interface GitHubWorkflowRun {
  id: number;
  name: string;
  event: string;
  status: string | null;
  conclusion: string | null;
  htmlUrl: string;
  runStartedAt: string | null;
  createdAt: string;
  updatedAt: string;
  durationLabel: string;
  headBranch: string | null;
}

export type GitHubRunsResult =
  | {
      status: 'ok';
      repo: string;
      fetchedAt: string;
      runs: GitHubWorkflowRun[];
    }
  | {
      status: 'unconfigured';
      missingVars: string[];
      fetchedAt: string;
    }
  | {
      status: 'error';
      message: string;
      httpStatus?: number;
      fetchedAt: string;
    };

interface RawGitHubRun {
  id: number;
  name?: string | null;
  display_title?: string | null;
  event?: string | null;
  status?: string | null;
  conclusion?: string | null;
  html_url?: string | null;
  run_started_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  head_branch?: string | null;
}

function formatDuration(
  startedIso: string | null | undefined,
  updatedIso: string | null | undefined,
  status: string | null | undefined
): string {
  if (!startedIso) return '—';
  const startMs = Date.parse(startedIso);
  if (!Number.isFinite(startMs)) return '—';

  const endMs =
    status === 'completed' && updatedIso ? Date.parse(updatedIso) : Date.now();
  if (!Number.isFinite(endMs) || endMs < startMs) return '—';

  const totalSeconds = Math.floor((endMs - startMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

/**
 * Server-only fetch of the latest ~15 GitHub Actions workflow runs.
 * Never exposes `GITHUB_ADMIN_TOKEN` to client components or logs.
 */
export async function fetchRecentWorkflowRuns(): Promise<GitHubRunsResult> {
  const fetchedAt = new Date().toISOString();
  const token = process.env.GITHUB_ADMIN_TOKEN?.trim();
  const owner = process.env.GITHUB_REPO_OWNER?.trim();
  const repo = process.env.GITHUB_REPO_NAME?.trim();

  const missingVars: string[] = [];
  if (!token) missingVars.push('GITHUB_ADMIN_TOKEN');
  if (!owner) missingVars.push('GITHUB_REPO_OWNER');
  if (!repo) missingVars.push('GITHUB_REPO_NAME');

  if (missingVars.length > 0) {
    return {
      status: 'unconfigured',
      missingVars,
      fetchedAt,
    };
  }

  const endpoint = `https://api.github.com/repos/${encodeURIComponent(
    owner!
  )}/${encodeURIComponent(repo!)}/actions/runs?per_page=15`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (!response.ok) {
      const hint =
        response.status === 401
          ? 'Token rejected (check GITHUB_ADMIN_TOKEN validity and Actions: Read-only scope).'
          : response.status === 403
            ? 'Access forbidden or GitHub API rate limit reached.'
            : response.status === 404
              ? 'Repository not found or token lacks access to this repo.'
              : `GitHub API returned HTTP ${response.status}.`;

      return {
        status: 'error',
        httpStatus: response.status,
        message: hint,
        fetchedAt,
      };
    }

    const payload = (await response.json()) as {
      workflow_runs?: RawGitHubRun[];
    };
    const rawRuns = Array.isArray(payload?.workflow_runs)
      ? payload.workflow_runs
      : [];

    const runs: GitHubWorkflowRun[] = rawRuns.slice(0, 15).map((run) => ({
      id: run.id,
      name: run.name || run.display_title || `Run #${run.id}`,
      event: run.event || 'unknown',
      status: run.status ?? null,
      conclusion: run.conclusion ?? null,
      htmlUrl:
        run.html_url ||
        `https://github.com/${owner}/${repo}/actions/runs/${run.id}`,
      runStartedAt: run.run_started_at ?? run.created_at ?? null,
      createdAt: run.created_at || fetchedAt,
      updatedAt: run.updated_at || fetchedAt,
      durationLabel: formatDuration(
        run.run_started_at ?? run.created_at,
        run.updated_at,
        run.status
      ),
      headBranch: run.head_branch ?? null,
    }));

    return {
      status: 'ok',
      repo: `${owner}/${repo}`,
      fetchedAt,
      runs,
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Failed to reach GitHub API: ${err.message}`
          : 'Failed to reach GitHub API.',
      fetchedAt,
    };
  }
}
