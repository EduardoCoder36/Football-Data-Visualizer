'use client';

import React, { useEffect, useId, useRef, useState } from 'react';

export function getFormBarLevel(formScore: number): 1 | 2 | 3 | 4 | 5 {
  if (formScore < 35) return 1;
  if (formScore < 45) return 2;
  if (formScore < 55) return 3;
  if (formScore < 65) return 4;
  return 5;
}

export const FORM_LEVEL_META: Record<1 | 2 | 3 | 4 | 5, { label: string; activeBar: string }> = {
  1: { label: 'Very Low', activeBar: 'bg-rose-600 dark:bg-rose-400' },
  2: { label: 'Low', activeBar: 'bg-amber-600 dark:bg-amber-400' },
  3: { label: 'Neutral', activeBar: 'bg-slate-600 dark:bg-neutral-300' },
  4: { label: 'Strong', activeBar: 'bg-emerald-600 dark:bg-emerald-400' },
  5: { label: 'Elite', activeBar: 'bg-emerald-700 dark:bg-emerald-300' },
};

const FORM_BAR_HEIGHTS = ['h-1.5', 'h-2', 'h-2.5', 'h-3', 'h-3.5'];

export function useTooltipState() {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef(false);

  const isOpen = isHovered || isFocused || isPinned;

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      }
    }

    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  const containerProps = {
    onMouseEnter: () => setIsHovered(true),
    onMouseLeave: () => setIsHovered(false),
  };

  const triggerProps = {
    onPointerDown: () => {
      pointerDownRef.current = true;
    },
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => {
      const fromPointer = pointerDownRef.current;
      pointerDownRef.current = false;
      if (fromPointer) return;
      try {
        if (!e.currentTarget.matches(':focus-visible')) return;
      } catch {
        // Ignore if :focus-visible is unsupported
      }
      setIsFocused(true);
    },
    onBlur: () => {
      pointerDownRef.current = false;
      setIsFocused(false);
    },
    onClick: () => {
      pointerDownRef.current = false;
      if (isPinned) {
        setIsPinned(false);
        setIsHovered(false);
        setIsFocused(false);
      } else {
        setIsPinned(true);
      }
    },
  };

  return { isOpen, containerRef, containerProps, triggerProps };
}

export function UnderlyingFormBars({
  formScore,
  teamName,
  align,
  showLabel = false,
}: {
  formScore: number;
  teamName: string;
  align: 'left' | 'right';
  showLabel?: boolean;
}) {
  const { isOpen, containerRef, containerProps, triggerProps } = useTooltipState();
  const tooltipId = useId();

  const level = getFormBarLevel(formScore);
  const meta = FORM_LEVEL_META[level];

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center gap-1.5"
      {...containerProps}
    >
      <div
        className="inline-flex items-end gap-[2px] h-3.5"
        role="img"
        aria-label={`${teamName} underlying form: ${meta.label} (${level} of 5)`}
      >
        {FORM_BAR_HEIGHTS.map((heightClass, idx) => {
          const active = idx < level;
          return (
            <span
              key={idx}
              className={`w-[3px] rounded-[1px] transition-colors ${heightClass} ${
                active ? meta.activeBar : 'bg-slate-200 dark:bg-neutral-700'
              }`}
            />
          );
        })}
      </div>

      {showLabel && (
        <span className="text-[11px] font-bold leading-none text-slate-800 dark:text-slate-200">
          {meta.label}
        </span>
      )}

      <button
        type="button"
        {...triggerProps}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={`What ${teamName}'s underlying form bars mean`}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-[10px] font-bold leading-none text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-white"
      >
        i
      </button>

      {isOpen && (
        <div
          className={`absolute top-full z-40 pt-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div
            id={tooltipId}
            role="tooltip"
            className="w-56 max-w-[calc(100vw-3rem)] rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-[11px] leading-snug text-slate-700 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <span className="block font-semibold text-slate-900 dark:text-white">
              Underlying Form: {meta.label}
            </span>
            <span className="mt-0.5 block">
              Measures the quality of chances created versus conceded in recent league games, regardless of match results.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
