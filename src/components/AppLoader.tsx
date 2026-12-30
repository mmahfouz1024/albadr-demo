import { AlBadrLogo } from './AlBadrLogo'

/** Fluid full-screen branded splash shown briefly during initial auth check */
export function BrandSplash() {
  return (
    <div
      dir="rtl"
      className="relative min-h-screen flex flex-col items-center justify-center bg-gradient-to-bl from-brand-950 via-brand-900 to-blue-800 overflow-hidden px-4"
    >
      {/* Ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-blue-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-8 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
          backgroundSize: '22px 22px',
        }}
      />

      <div className="relative z-10 flex flex-col items-center gap-5 animate-page-enter">
        {/* Pulsing halo + floating logo squircle */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-3xl bg-sky-300/25 blur-xl animate-pulse"
          />
          <div className="relative w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md ring-1 ring-white/25 shadow-2xl flex items-center justify-center animate-albadr-float">
            <AlBadrLogo variant="light" className="w-16 h-12 drop-shadow-md" />
          </div>
        </div>

        <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-wide">
          شركة البدر للتوريدات
        </h1>

        {/* Fluid indeterminate glossy progress bar */}
        <div className="w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="w-2/5 h-full rounded-full bg-gradient-to-l from-sky-300 via-white to-blue-300 animate-albadr-bar" />
        </div>
      </div>
    </div>
  )
}

/** Shimmer skeleton mirroring the exact header + hero + 6-icon grid layout */
export function AppShellSkeleton() {
  return (
    <div dir="rtl" className="min-h-screen flex flex-col bg-slate-50">
      {/* Matching sticky navy gradient header */}
      <header className="sticky top-0 z-30 bg-gradient-to-l from-brand-950 via-brand-900 to-brand-800 text-white shadow-md border-b border-white/10 relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-9 sm:w-11 sm:h-10 rounded-xl bg-white/10 ring-1 ring-white/25 flex items-center justify-center shrink-0">
              <AlBadrLogo variant="light" className="w-7 h-5 sm:w-8 sm:h-6" />
            </div>
            <div>
              <div className="font-extrabold text-sm sm:text-base leading-tight">
                شركة البدر للتوريدات
              </div>
              <div className="mt-1 h-2.5 w-24 rounded-full skeleton-shimmer-dark" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl skeleton-shimmer-dark" />
            <div className="w-8 h-8 sm:w-16 sm:h-8 rounded-xl skeleton-shimmer-dark" />
          </div>
        </div>

        {/* Slim fluid progress sweep */}
        <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-white/10 overflow-hidden">
          <div className="w-1/3 h-full bg-gradient-to-l from-sky-300 via-white to-blue-300 animate-albadr-bar" />
        </div>
      </header>

      <main className="flex-1 p-3 sm:p-5 lg:p-6">
        <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 animate-page-enter">
          {/* Hero KPI Skeleton */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-950 via-brand-900 to-blue-800 p-4 sm:p-6 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-2">
                <div className="h-6 w-52 sm:w-64 rounded-full skeleton-shimmer-dark" />
                <div className="h-3.5 w-40 sm:w-52 rounded-full skeleton-shimmer-dark" />
              </div>
              <div className="hidden sm:flex items-center gap-2">
                <div className="h-9 w-28 rounded-xl skeleton-shimmer-dark" />
                <div className="h-9 w-24 rounded-xl skeleton-shimmer-dark" />
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-white/10 border border-white/15 p-3 sm:p-3.5 space-y-2"
                >
                  <div className="h-3 w-20 rounded-full skeleton-shimmer-dark" />
                  <div className="h-6 w-28 rounded-lg skeleton-shimmer-dark" />
                </div>
              ))}
            </div>
          </div>

          {/* 6-Icon Grid Skeleton */}
          <div className="space-y-3.5">
            <div className="space-y-1.5 px-0.5">
              <div className="h-5 w-28 rounded-full skeleton-shimmer" />
              <div className="h-3 w-44 rounded-full skeleton-shimmer" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="rounded-3xl bg-white border border-slate-200/80 p-4 sm:p-6 flex flex-col items-center text-center shadow-sm"
                >
                  <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-[22px] skeleton-shimmer mb-3.5 sm:mb-4" />
                  <div className="h-4 w-24 sm:w-32 rounded-full skeleton-shimmer" />
                  <div className="h-3 w-28 sm:w-40 rounded-full skeleton-shimmer mt-2" />
                  <div className="h-5 w-20 rounded-full skeleton-shimmer mt-3.5" />
                </div>
              ))}
            </div>
          </div>

          {/* Horizontal Settings Bar Skeleton */}
          <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl skeleton-shimmer shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-44 rounded-full skeleton-shimmer" />
              <div className="h-3 w-64 max-w-full rounded-full skeleton-shimmer" />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
