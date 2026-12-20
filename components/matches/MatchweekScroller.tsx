'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface MatchweekScrollerProps {
  availableMatchdays: number[];
  selectedMatchday: number;
  onSelectMatchday: (gw: number) => void;
  activeMatchday?: number;
  pastBeforeMatchday?: number;
  pulseActiveDot?: boolean;
  userInteracted?: boolean;
}

export const MatchweekScroller: React.FC<MatchweekScrollerProps> = ({
  availableMatchdays,
  selectedMatchday,
  onSelectMatchday,
  activeMatchday,
  pastBeforeMatchday,
  pulseActiveDot = false,
  userInteracted = false,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const container = scrollerRef.current;
    if (!container) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    setCanScrollLeft(container.scrollLeft > 2);
    setCanScrollRight(container.scrollLeft < maxScrollLeft - 2);
  }, []);

  const handleScrollBy = useCallback((direction: 'left' | 'right') => {
    const container = scrollerRef.current;
    if (!container) return;
    const distance = Math.max(180, Math.round(container.clientWidth * 0.65));
    container.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  }, []);

  // Auto-center selected matchweek pill
  useEffect(() => {
    const container = scrollerRef.current;
    const pill = pillRefs.current.get(Number(selectedMatchday));
    if (!container || !pill) return;

    const containerRect = container.getBoundingClientRect();
    const pillRect = pill.getBoundingClientRect();
    const rawTargetLeft =
      container.scrollLeft +
      (pillRect.left - containerRect.left) -
      container.clientWidth / 2 +
      pillRect.width / 2;
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScrollLeft, rawTargetLeft));

    container.scrollTo({
      left: targetLeft,
      behavior: userInteracted ? 'smooth' : 'auto',
    });
    updateScrollButtons();
  }, [selectedMatchday, availableMatchdays, userInteracted, updateScrollButtons]);

  // Keep chevron disabled states synced on scroll & resize
  useEffect(() => {
    const container = scrollerRef.current;
    if (!container) return;

    updateScrollButtons();
    const rafId = window.requestAnimationFrame(updateScrollButtons);
    container.addEventListener('scroll', updateScrollButtons, { passive: true });
    window.addEventListener('resize', updateScrollButtons);

    return () => {
      window.cancelAnimationFrame(rafId);
      container.removeEventListener('scroll', updateScrollButtons);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [availableMatchdays, updateScrollButtons]);

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => handleScrollBy('left')}
        disabled={!canScrollLeft}
        aria-label="Scroll matchweeks left"
        className="hidden sm:inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-300/80 bg-white/95 text-slate-700 shadow-sm transition-all hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/95 disabled:hover:text-slate-700 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-neutral-300 dark:shadow-none dark:hover:bg-neutral-800 dark:hover:text-white dark:disabled:hover:bg-neutral-900/80 dark:disabled:hover:text-neutral-300"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <div
        ref={scrollerRef}
        className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {availableMatchdays.map((gw) => {
          const isSelected = Number(selectedMatchday) === Number(gw);
          const isActive =
            activeMatchday !== undefined && Number(gw) === Number(activeMatchday);
          const isPast =
            pastBeforeMatchday !== undefined && Number(gw) < Number(pastBeforeMatchday);

          return (
            <button
              key={gw}
              ref={(el) => {
                if (el) {
                  pillRefs.current.set(Number(gw), el);
                } else {
                  pillRefs.current.delete(Number(gw));
                }
              }}
              type="button"
              onClick={() => onSelectMatchday(Number(gw))}
              aria-pressed={isSelected}
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                isSelected
                  ? 'bg-brand-green-day text-white shadow-lg shadow-brand-green-day/20 dark:bg-emerald-500 dark:text-neutral-950 dark:shadow-emerald-500/20'
                  : isActive
                    ? 'border border-brand-green-day/60 bg-white/95 text-brand-green-day shadow-sm hover:bg-emerald-50 dark:border-emerald-500/50 dark:bg-neutral-900 dark:text-emerald-300 dark:shadow-none dark:hover:bg-neutral-800'
                    : isPast
                      ? 'border border-slate-300/80 bg-white/95 text-slate-700 shadow-sm hover:bg-white hover:text-slate-950 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400 dark:shadow-none dark:hover:bg-neutral-900 dark:hover:text-neutral-200'
                      : 'border border-slate-300/70 bg-white/85 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-neutral-900 dark:bg-neutral-900/30 dark:text-neutral-400 dark:hover:text-neutral-300'
              }`}
            >
              <span>GW {gw}</span>
              {isActive && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${pulseActiveDot ? 'animate-pulse ' : ''}${
                    isSelected
                      ? 'bg-white dark:bg-neutral-950'
                      : 'bg-brand-green-day dark:bg-emerald-400'
                  }`}
                />
              )}
              {isPast && (
                <span
                  className={`text-[10px] ${
                    isSelected
                      ? 'text-white/90 dark:text-neutral-950/80'
                      : 'text-slate-500 dark:text-neutral-400'
                  }`}
                >
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => handleScrollBy('right')}
        disabled={!canScrollRight}
        aria-label="Scroll matchweeks right"
        className="hidden sm:inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-300/80 bg-white/95 text-slate-700 shadow-sm transition-all hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/95 disabled:hover:text-slate-700 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-neutral-300 dark:shadow-none dark:hover:bg-neutral-800 dark:hover:text-white dark:disabled:hover:bg-neutral-900/80 dark:disabled:hover:text-neutral-300"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>
  );
};

export default MatchweekScroller;
