'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';
import { ThemeToggle } from '@/components/theme/ThemeToggle';

const NAV_LINKS = [
  { href: '/', label: 'Home', shortLabel: 'Home' },
  { href: '/visualizer', label: 'Visualisations & Comparisons', shortLabel: 'Visualisations' },
  { href: '/matches', label: 'Matches', shortLabel: 'Matches' },
  { href: '/v2', label: 'Predictions', shortLabel: 'Predictions' },
  { href: '/fpl-recommendations', label: 'FPL Recommendations', shortLabel: 'FPL Picks' },
  { href: '/players', label: 'Player Stats', shortLabel: 'Player Stats' },
] as const;

function isNavItemActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-300/80 bg-white/90 shadow-sm shadow-slate-900/[0.03] backdrop-blur-md transition-colors dark:border-slate-800/80 dark:bg-brand-black/80 dark:shadow-none">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green"
        >
          <SplitPitchLogo size={34} showWordmark />
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
          {NAV_LINKS.map((item) => {
            const isActive = isNavItemActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-brand-stadium dark:hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
        </div>
      </div>

      {/* Compact mobile navigation bar (no horizontal overflow at 375px) */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden flex-wrap items-center justify-center gap-1 border-t border-slate-300/60 px-2 py-2 dark:border-slate-800/70"
      >
        {NAV_LINKS.map((item) => {
          const isActive = isNavItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-green-day/15 text-brand-green-day dark:bg-brand-green/20 dark:text-brand-green'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-brand-stadium'
              }`}
            >
              {item.shortLabel}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
