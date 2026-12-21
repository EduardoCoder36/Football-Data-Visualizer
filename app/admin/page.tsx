import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { verifyAdminAccess } from '@/lib/admin/auth';
import { computeNextScheduledRuns } from '@/lib/admin/cronSchedule';
import { fetchRecentWorkflowRuns } from '@/lib/admin/github';
import { fetchAllTableSnapshots } from '@/lib/admin/dbSnapshots';
import { fetchPredictionWorkingsData } from '@/lib/admin/predictionWorkings';
import { getFplRecommendationsData } from '@/lib/queries/fplRecommendations';
import { getFplModelTeamData } from '@/lib/queries/fplModelTeam';
import { AdminSignOutButton } from '@/components/admin/AdminSignOutButton';
import { AutomationHealthSection } from '@/components/admin/AutomationHealthSection';
import { DatabaseSnapshotsSection } from '@/components/admin/DatabaseSnapshotsSection';
import { PredictionWorkingsSection } from '@/components/admin/PredictionWorkingsSection';
import { FplModelSection } from '@/components/admin/FplModelSection';

export const metadata: Metadata = {
  title: 'Admin Control Room — SplitPitch',
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';

export default async function AdminControlRoomPage() {
  // Defense-in-depth server verification via getClaims() + ADMIN_EMAIL
  const authResult = await verifyAdminAccess();

  if (authResult.status === 'misconfigured') {
    redirect('/admin/login?error=misconfigured');
  }
  if (authResult.status === 'unauthenticated') {
    redirect('/admin/login');
  }
  if (authResult.status === 'unauthorized') {
    redirect('/admin/login?error=unauthorized');
  }

  const fetchedAtUtc = `${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  const scheduledRuns = computeNextScheduledRuns(new Date());

  const [githubRuns, tableSnapshots, predictionWorkings, fplRecommendations, fplModelTeam] =
    await Promise.all([
      fetchRecentWorkflowRuns(),
      fetchAllTableSnapshots(),
      fetchPredictionWorkingsData(),
      getFplRecommendationsData(),
      getFplModelTeamData(),
    ]);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Compact Admin Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300/80 bg-white/95 px-4 py-3.5 shadow-sm sm:px-5 dark:border-slate-700/80 dark:bg-slate-900/85">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Admin Control Room
            </h1>
            <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Read-Only
            </span>
          </div>
          <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
            Fetched {fetchedAtUtc} · Refresh browser to re-poll
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            {authResult.email}
          </span>
          <AdminSignOutButton />
        </div>
      </header>

      <AutomationHealthSection
        scheduledRuns={scheduledRuns}
        githubRuns={githubRuns}
      />

      <DatabaseSnapshotsSection snapshots={tableSnapshots} />

      <PredictionWorkingsSection
        predictions={predictionWorkings.predictions}
        profilesById={predictionWorkings.profilesById}
        profilesByName={predictionWorkings.profilesByName}
        error={predictionWorkings.error}
      />

      <FplModelSection payload={fplRecommendations} modelTeam={fplModelTeam} />
    </main>
  );
}
