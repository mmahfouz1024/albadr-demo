interface AlBadrLogoProps {
  variant?: 'brand' | 'light'
  className?: string
}

/**
 * Vector recreation of Al-Badr's stepped blue architectural pyramid logo
 * from the company's printed statement pad (6 stacked sweeping tiers).
 */
export function AlBadrLogo({ variant = 'brand', className = 'w-12 h-9' }: AlBadrLogoProps) {
  const leftFacet = variant === 'light' ? '#bfdbfe' : '#1e3a8a'
  const rightFacet = variant === 'light' ? '#ffffff' : '#2563eb'
  const baseAccent = variant === 'light' ? '#93c5fd' : '#1d4ed8'

  return (
    <svg
      viewBox="0 0 80 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="شعار شركة البدر للتوريدات"
      role="img"
    >
      {/* Tier 1 (Peak) */}
      <polygon points="48,5 40,14 48,14" fill={leftFacet} />
      <polygon points="48,5 62,15.5 48,14" fill={rightFacet} />

      {/* Tier 2 */}
      <polygon points="38.5,16.5 32.5,23.5 48,21.8 48,16.5" fill={leftFacet} />
      <polygon points="48,16.5 48,21.8 66,23.8 63,18.2" fill={rightFacet} />

      {/* Tier 3 */}
      <polygon points="30.5,25.8 25,31.5 48,29.5 48,24.2" fill={leftFacet} />
      <polygon points="48,24.2 48,29.5 70,31.8 67.5,26.2" fill={rightFacet} />

      {/* Tier 4 */}
      <polygon points="23,33.8 18,39.2 48,37 48,31.8" fill={leftFacet} />
      <polygon points="48,31.8 48,37 73,39.4 71,34" fill={rightFacet} />

      {/* Tier 5 */}
      <polygon points="16,41.4 11.2,46.6 48,44.6 48,39.4" fill={leftFacet} />
      <polygon points="48,39.4 48,44.6 75.5,47 73.8,41.6" fill={rightFacet} />

      {/* Tier 6 (Strong sweeping foundation base) */}
      <polygon points="9,49 4,54.8 48,52.8 48,47" fill={leftFacet} />
      <polygon points="48,47 48,52.8 77,55 75.8,49.4" fill={rightFacet} />

      {/* Subtle architectural baseline */}
      <rect x="4" y="55.6" width="73" height="2" rx="1" fill={baseAccent} opacity="0.9" />
    </svg>
  )
}
