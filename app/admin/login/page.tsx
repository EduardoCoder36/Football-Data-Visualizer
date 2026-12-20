import React from 'react';
import type { Metadata } from 'next';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';

export const metadata: Metadata = {
  title: 'Admin Sign In — SplitPitch',
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';

interface AdminLoginPageProps {
  searchParams: Promise<{ error?: string }>;
}

function getInitialErrorMessage(errorCode: string | undefined): string | null {
  if (errorCode === 'unauthorized') {
    return 'Access denied. That account is not allowlisted for the Admin Control Room.';
  }
  if (errorCode === 'misconfigured') {
    return 'Admin authentication is not fully configured. Check server environment variables.';
  }
  return null;
}

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps) {
  const params = await searchParams;
  const initialError = getInitialErrorMessage(params?.error);

  return (
    <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
      <div className="space-y-5 rounded-xl border border-slate-300/80 bg-white/95 p-6 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Private · Read-Only Ops
          </p>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Admin Control Room
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Sign in with the allowlisted maintainer account to view automation
            health, database snapshots, and V2 prediction workings.
          </p>
        </div>

        <AdminLoginForm initialError={initialError} />
      </div>
    </main>
  );
}
