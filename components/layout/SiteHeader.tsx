'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';
import { ThemeToggle } from '@/components/theme/ThemeToggle';

interface NavLinkItem {
  href: string;
  label: string;
  shortLabel: string;
  badge?: string;
}

const NAV_LINKS: readonly NavLinkItem[] = [
  { href: '/', label: 'Home', shortLabel: 'Home' },
  { href: '/visualizer', label: 'Visualisations & Comparisons', shortLabel: 'Visualisations' },
  { href: '/matches', label: 'Matches', shortLabel: 'Matches' },
  { href: '/v2', label: 'Predictions', shortLabel: 'Predictions' },
  { href: '/fpl-recommendations', label: 'FPL Recommendations', shortLabel: 'FPL Picks' },
  { href: '/manager', label: 'Manager', shortLabel: 'Manager', badge: 'Soon' },
];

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
          className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green"
        >
          <SplitPitchLogo size={34} showWordmark />
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex lg:gap-1.5">
          {NAV_LINKS.map((item) => {
            const isActive = isNavItemActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors lg:px-3 ${
                  isActive
                    ? 'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-brand-stadium dark:hover:text-white'
                }`}
              >
                <span className="lg:hidden">{item.shortLabel}</span>
                <span className="hidden lg:inline">{item.label}</span>
                {item.badge && (
                  <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.25 text-[9.5px] font-bold uppercase tracking-wide text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
        </div>
      </div>

      {/* Compact mobile navigation bar (no horizontal overflow at 390px) */}
      <nav
        aria-label="Mobile navigation"
        className="flex flex-wrap items-center justify-center gap-1 border-t border-slate-300/60 px-2 py-2 md:hidden dark:border-slate-800/70"
      >
        {NAV_LINKS.map((item) => {
          const isActive = isNavItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-green-day/15 text-brand-green-day dark:bg-brand-green/20 dark:text-brand-green'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-brand-stadium'
              }`}
            >
              <span>{item.shortLabel}</span>
              {item.badge && (
                <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/12 px-1.5 text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
