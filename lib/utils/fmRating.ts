/**
 * Pure Football Manager (FM 1-100) attribute & overall rating color/badge helpers.
 * Safe for both Next.js Server Components and Client Components.
 */

export function getFmBadgeClasses(value: number): string {
  if (value >= 85) {
    return 'text-emerald-700 font-bold bg-emerald-50 border border-emerald-300 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-500/30';
  }
  if (value >= 70) {
    return 'text-cyan-700 font-semibold bg-cyan-50 border border-cyan-300 dark:text-cyan-400 dark:bg-cyan-950/30 dark:border-cyan-500/20';
  }
  if (value >= 55) {
    return 'text-slate-700 font-medium border border-slate-300 bg-slate-100 dark:text-zinc-200 dark:border-zinc-800 dark:bg-zinc-900/60';
  }
  return 'text-slate-500 border border-slate-200 bg-slate-50 dark:text-zinc-500 dark:border-zinc-800/60 dark:bg-zinc-950/40';
}

export function getFmBarColorClass(value: number): string {
  if (value >= 85) return 'bg-emerald-500 dark:bg-emerald-400';
  if (value >= 70) return 'bg-cyan-500 dark:bg-cyan-400';
  if (value >= 55) return 'bg-slate-400 dark:bg-zinc-400';
  return 'bg-slate-300 dark:bg-zinc-700';
}

export function getFmOvrRingClasses(ovr: number): string {
  if (ovr >= 80) {
    return 'border-emerald-500 text-emerald-700 bg-emerald-50 shadow-emerald-500/15 dark:border-emerald-400 dark:text-emerald-300 dark:bg-emerald-950/60 dark:shadow-emerald-500/20';
  }
  if (ovr >= 70) {
    return 'border-cyan-500 text-cyan-700 bg-cyan-50 shadow-cyan-500/15 dark:border-cyan-400 dark:text-cyan-300 dark:bg-cyan-950/60 dark:shadow-cyan-500/20';
  }
  if (ovr >= 60) {
    return 'border-blue-500 text-blue-700 bg-blue-50 shadow-blue-500/10 dark:border-blue-400 dark:text-blue-200 dark:bg-blue-950/50 dark:shadow-blue-500/15';
  }
  return 'border-slate-400 text-slate-700 bg-slate-100 dark:border-zinc-600 dark:text-zinc-200 dark:bg-zinc-900/80';
}

export function getFmOvrTierLabel(ovr: number): string {
  if (ovr >= 80) return 'World Class';
  if (ovr >= 72) return 'First Team Star';
  if (ovr >= 64) return 'Premier League Starter';
  if (ovr > 50) return 'Squad Rotation';
  return 'Baseline';
}
