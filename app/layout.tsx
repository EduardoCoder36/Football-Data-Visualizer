import '@/styles/globals.css';
import React from 'react';
import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { StadiumBackdrop } from '@/components/layout/StadiumBackdrop';
import { SiteHeader } from '@/components/layout/SiteHeader';

export const metadata: Metadata = {
  title: 'SplitPitch — Every matchday, measured against history',
  description:
    'SplitPitch delivers Premier League trajectory visualisations, match predictions, post-match insights, and FPL tools — every matchday, measured against history.',
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem('splitpitch-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = (stored === 'light' || stored === 'dark') ? stored : (prefersDark ? 'dark' : 'light');
    var root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.classList.toggle('light', resolved === 'light');
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.content = (stored === 'light' || stored === 'dark') ? stored : 'light dark';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-transparent antialiased text-slate-900 selection:bg-brand-green selection:text-brand-black dark:text-slate-100">
        <ThemeProvider>
          <StadiumBackdrop />
          <SiteHeader />
          <div className="relative">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  );
}
