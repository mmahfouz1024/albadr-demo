interface IconProps {
  className?: string
}

/** Dump truck silhouette with tilted cargo bed, load mound, wheels, and road highlight */
export function TripsAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Ground / speed line */}
      <rect x="6" y="38" width="36" height="2.6" rx="1.3" fill="#ffffff" fillOpacity="0.32" />
      {/* Load mound (sand/gravel) */}
      <path
        d="M21 18.5C23.5 13 28.5 11.5 34.5 12.5C37.5 13 39.8 14.8 41 17.5L21 18.5Z"
        fill="#fde68a"
        fillOpacity="0.92"
      />
      <circle cx="29" cy="14.6" r="1.2" fill="#f59e0b" fillOpacity="0.55" />
      <circle cx="34.5" cy="15.3" r="1" fill="#f59e0b" fillOpacity="0.5" />
      {/* Tilted cargo dump bed */}
      <path
        d="M19.5 17.5L41.5 15.6C42.9 15.5 44 16.7 43.8 18.1L42.2 28.6C42 29.7 41.1 30.5 40 30.5H20.8C19.6 30.5 18.6 29.5 18.6 28.3V18.8C18.6 18.1 19 17.6 19.5 17.5Z"
        fill="#ffffff"
      />
      {/* Subtle rib lines on bed */}
      <rect x="24" y="20" width="2.2" height="7.5" rx="1.1" fill="#2563eb" fillOpacity="0.22" />
      <rect x="30" y="19.5" width="2.2" height="8" rx="1.1" fill="#2563eb" fillOpacity="0.22" />
      <rect x="36" y="19" width="2.2" height="8.5" rx="1.1" fill="#2563eb" fillOpacity="0.22" />
      {/* Chassis beam */}
      <rect x="7" y="29.5" width="35" height="3.6" rx="1.8" fill="#ffffff" fillOpacity="0.45" />
      {/* Truck cab */}
      <path
        d="M16.5 19H11.8C10.3 19 9 19.9 8.4 21.3L6.4 26.2C6.1 26.9 6 27.6 6 28.3V30.5C6 31.6 6.9 32.5 8 32.5H16.5C17.6 32.5 18.5 31.6 18.5 30.5V21C18.5 19.9 17.6 19 16.5 19Z"
        fill="#ffffff"
        fillOpacity="0.92"
      />
      {/* Cab window */}
      <path
        d="M15.4 21.2H11.9C11.1 21.2 10.4 21.7 10.1 22.4L8.8 25.6H15.4C15.9 25.6 16.3 25.2 16.3 24.7V22.1C16.3 21.6 15.9 21.2 15.4 21.2Z"
        fill="#1e40af"
        fillOpacity="0.38"
      />
      {/* Headlight */}
      <rect x="5.5" y="27.4" width="2.5" height="2" rx="1" fill="#fde047" />
      {/* Wheels */}
      <circle cx="13" cy="34.5" r="4.6" fill="#0f172a" fillOpacity="0.35" />
      <circle cx="13" cy="34.5" r="3.6" fill="#ffffff" />
      <circle cx="13" cy="34.5" r="1.5" fill="#1d4ed8" fillOpacity="0.55" />
      <circle cx="34.5" cy="34.5" r="4.6" fill="#0f172a" fillOpacity="0.35" />
      <circle cx="34.5" cy="34.5" r="3.6" fill="#ffffff" />
      <circle cx="34.5" cy="34.5" r="1.5" fill="#1d4ed8" fillOpacity="0.55" />
    </svg>
  )
}

/** Ledger document sheet with header bar, aligned rows, and verified seal badge */
export function StatementAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Back sheet shadow */}
      <rect
        x="14"
        y="6"
        width="25"
        height="32"
        rx="4"
        fill="#ffffff"
        fillOpacity="0.3"
      />
      {/* Main document sheet */}
      <rect x="10" y="9" width="26" height="33" rx="4.5" fill="#ffffff" />
      {/* Document top header bar */}
      <path
        d="M10 13.5C10 11.0147 12.0147 9 14.5 9H31.5C33.9853 9 36 11.0147 36 13.5V16.5H10V13.5Z"
        fill="#c7d2fe"
        fillOpacity="0.65"
      />
      <rect x="14" y="11.7" width="12" height="2.4" rx="1.2" fill="#312e81" fillOpacity="0.45" />
      <circle cx="31" cy="12.9" r="1.6" fill="#4f46e5" fillOpacity="0.55" />
      {/* Ledger rows */}
      <rect x="14" y="20.5" width="10" height="2.4" rx="1.2" fill="#3730a3" fillOpacity="0.3" />
      <rect x="26.5" y="20.5" width="5.5" height="2.4" rx="1.2" fill="#3730a3" fillOpacity="0.5" />
      <rect x="14" y="25.8" width="10" height="2.4" rx="1.2" fill="#3730a3" fillOpacity="0.3" />
      <rect x="26.5" y="25.8" width="5.5" height="2.4" rx="1.2" fill="#3730a3" fillOpacity="0.5" />
      <rect x="14" y="31.1" width="18" height="2.2" rx="1.1" fill="#3730a3" fillOpacity="0.18" />
      <rect x="20" y="35.6" width="12" height="2.8" rx="1.4" fill="#312e81" fillOpacity="0.45" />
      {/* Verified seal badge at bottom-left */}
      <circle cx="11.5" cy="36.5" r="7.5" fill="#1e1b4b" fillOpacity="0.22" />
      <circle cx="11.5" cy="36.5" r="6.2" fill="#34d399" />
      <path
        d="M8.7 36.6L10.7 38.6L14.5 34.4"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Layered business contacts / two figures with building badge accent */
export function PartiesAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Subtle building block behind */}
      <rect x="29" y="10" width="11" height="19" rx="2.5" fill="#ffffff" fillOpacity="0.25" />
      <rect x="31.5" y="13" width="2.2" height="2.2" rx="0.6" fill="#ffffff" fillOpacity="0.45" />
      <rect x="35.3" y="13" width="2.2" height="2.2" rx="0.6" fill="#ffffff" fillOpacity="0.45" />
      <rect x="31.5" y="17.2" width="2.2" height="2.2" rx="0.6" fill="#ffffff" fillOpacity="0.45" />
      <rect x="35.3" y="17.2" width="2.2" height="2.2" rx="0.6" fill="#ffffff" fillOpacity="0.45" />
      {/* Secondary figure (left-back) */}
      <circle cx="14.5" cy="18.5" r="5" fill="#ffffff" fillOpacity="0.55" />
      <path
        d="M6.5 34.5C6.5 29.8 10.1 26.2 14.5 26.2C18.9 26.2 22.5 29.8 22.5 34.5C22.5 35.9 21.4 37 20 37H9C7.6 37 6.5 35.9 6.5 34.5Z"
        fill="#ffffff"
        fillOpacity="0.45"
      />
      {/* Primary figure (center-front) */}
      <circle cx="25.5" cy="16.5" r="6.4" fill="#0f766e" fillOpacity="0.18" />
      <circle cx="25.5" cy="16" r="5.8" fill="#ffffff" />
      <path
        d="M14.5 36.2C14.5 30.2 19.4 25.5 25.5 25.5C31.6 25.5 36.5 30.2 36.5 36.2C36.5 37.9 35.1 39.2 33.5 39.2H17.5C15.9 39.2 14.5 37.9 14.5 36.2Z"
        fill="#ffffff"
      />
      {/* Accent collar highlight */}
      <path
        d="M22.2 26.1L25.5 30.6L28.8 26.1C27.8 25.7 26.7 25.5 25.5 25.5C24.3 25.5 23.2 25.7 22.2 26.1Z"
        fill="#a5f3fc"
      />
      {/* Handshake / partner dot badge */}
      <circle cx="37.5" cy="34.5" r="5.2" fill="#0e7490" fillOpacity="0.25" />
      <circle cx="37.5" cy="34.5" r="4.2" fill="#fde68a" />
      <path
        d="M35.6 34.5H39.4M37.5 32.6V36.4"
        stroke="#0f766e"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Sleek wallet & banknote stack with bright coin/check badge */
export function PaymentsAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Banknote peeking from top */}
      <rect
        x="11"
        y="9"
        width="24"
        height="13"
        rx="3"
        transform="rotate(-5 11 9)"
        fill="#ffffff"
        fillOpacity="0.45"
      />
      <rect
        x="15"
        y="10.5"
        width="23"
        height="12"
        rx="2.8"
        fill="#a7f3d0"
        fillOpacity="0.88"
      />
      {/* Main wallet body */}
      <rect x="7" y="15.5" width="33" height="23.5" rx="5.5" fill="#ffffff" />
      {/* Top flap shading */}
      <path
        d="M7 20.5C7 17.7386 9.23858 15.5 12 15.5H34.5C37.2614 15.5 39.5 17.7386 39.5 20.5V21.5H7V20.5Z"
        fill="#10b981"
        fillOpacity="0.18"
      />
      {/* Decorative subtle line */}
      <rect x="11.5" y="29.5" width="12" height="2.4" rx="1.2" fill="#059669" fillOpacity="0.22" />
      <rect x="11.5" y="33.5" width="7.5" height="2.2" rx="1.1" fill="#059669" fillOpacity="0.15" />
      {/* Clasp flap */}
      <path
        d="M31.5 24H41.5C42.6 24 43.5 24.9 43.5 26V30C43.5 31.1 42.6 32 41.5 32H31.5C29.3 32 27.5 30.2 27.5 28C27.5 25.8 29.3 24 31.5 24Z"
        fill="#d1fae5"
      />
      <circle cx="31.8" cy="28" r="2.2" fill="#047857" />
      {/* Bright golden coin badge */}
      <circle cx="37.5" cy="13.5" r="6.4" fill="#064e3b" fillOpacity="0.2" />
      <circle cx="37.5" cy="13.5" r="5.5" fill="#fbbf24" />
      <path
        d="M35.2 13.6L36.8 15.2L39.9 11.9"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Ascending rounded bars with glowing trend arrow & data dots */
export function ReportsAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Baseline */}
      <rect x="7" y="38.2" width="34" height="2.8" rx="1.4" fill="#ffffff" fillOpacity="0.4" />
      {/* Ascending bars */}
      <rect x="9" y="27.5" width="7.5" height="10" rx="2.6" fill="#ffffff" fillOpacity="0.58" />
      <rect x="20.2" y="21" width="7.5" height="16.5" rx="2.6" fill="#ffffff" fillOpacity="0.82" />
      <rect x="31.5" y="14.5" width="7.5" height="23" rx="2.6" fill="#ffffff" />
      {/* Subtle bar inner highlight */}
      <rect x="33.2" y="16.5" width="2" height="18.5" rx="1" fill="#f59e0b" fillOpacity="0.2" />
      {/* Rising trend line */}
      <path
        d="M11 21L21.5 14.5L28 17L37.8 8.8"
        stroke="#fef08a"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrow head */}
      <path
        d="M33.2 8.2H38.5V13.5"
        stroke="#fef08a"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Data node dots */}
      <circle cx="11" cy="21" r="2.6" fill="#ffffff" />
      <circle cx="21.5" cy="14.5" r="2.6" fill="#ffffff" />
      <circle cx="28" cy="17" r="2.2" fill="#fef08a" />
    </svg>
  )
}

/** Precision multi-tooth gear with inner ring and subtle control sliders accent */
export function SettingsAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Soft back halo ring */}
      <circle cx="24" cy="24" r="16.5" fill="#ffffff" fillOpacity="0.14" />
      {/* Outer gear teeth */}
      <path
        d="M21.2 6.5C21.4 5.4 22.4 4.6 23.5 4.6H24.5C25.6 4.6 26.6 5.4 26.8 6.5L27.4 9.5C28.8 9.9 30.1 10.4 31.3 11.1L33.8 9.4C34.7 8.8 35.9 8.9 36.7 9.7L37.4 10.4C38.2 11.2 38.3 12.4 37.7 13.3L36 15.8C36.7 17 37.2 18.3 37.6 19.7L40.6 20.3C41.7 20.5 42.5 21.5 42.5 22.6V23.6C42.5 24.7 41.7 25.7 40.6 25.9L37.6 26.5C37.2 27.9 36.7 29.2 36 30.4L37.7 32.9C38.3 33.8 38.2 35 37.4 35.8L36.7 36.5C35.9 37.3 34.7 37.4 33.8 36.8L31.3 35.1C30.1 35.8 28.8 36.3 27.4 36.7L26.8 39.7C26.6 40.8 25.6 41.6 24.5 41.6H23.5C22.4 41.6 21.4 40.8 21.2 39.7L20.6 36.7C19.2 36.3 17.9 35.8 16.7 35.1L14.2 36.8C13.3 37.4 12.1 37.3 11.3 36.5L10.6 35.8C9.8 35 9.7 33.8 10.3 32.9L12 30.4C11.3 29.2 10.8 27.9 10.4 26.5L7.4 25.9C6.3 25.7 5.5 24.7 5.5 23.6V22.6C5.5 21.5 6.3 20.5 7.4 20.3L10.4 19.7C10.8 18.3 11.3 17 12 15.8L10.3 13.3C9.7 12.4 9.8 11.2 10.6 10.4L11.3 9.7C12.1 8.9 13.3 8.8 14.2 9.4L16.7 11.1C17.9 10.4 19.2 9.9 20.6 9.5L21.2 6.5Z"
        fill="#ffffff"
      />
      {/* Inner precision ring */}
      <circle cx="24" cy="23.1" r="8.2" fill="#334155" fillOpacity="0.28" />
      <circle cx="24" cy="23.1" r="5.2" fill="#38bdf8" fillOpacity="0.88" />
      <circle cx="24" cy="23.1" r="2.2" fill="#ffffff" />
      {/* Mini sliders accent badge at bottom-left */}
      <circle cx="36.5" cy="36.2" r="6.2" fill="#0f172a" fillOpacity="0.35" />
      <circle cx="36.5" cy="36.2" r="5.2" fill="#94a3b8" />
      <path
        d="M33.8 34.8H39.2M33.8 37.6H39.2"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="35.3" cy="34.8" r="1.2" fill="#0f172a" />
      <circle cx="37.8" cy="37.6" r="1.2" fill="#0f172a" />
    </svg>
  )
}

/** Layered database cylinders with glossy highlights and glowing emerald live status node */
export function DatabaseAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Bottom cylinder body */}
      <path
        d="M9 28.5V35.5C9 39.09 15.72 42 24 42C32.28 42 39 39.09 39 35.5V28.5C39 32.09 32.28 35 24 35C15.72 35 9 32.09 9 28.5Z"
        fill="#ffffff"
        fillOpacity="0.72"
      />
      {/* Middle cylinder body */}
      <path
        d="M9 19.5V26.5C9 30.09 15.72 33 24 33C32.28 33 39 30.09 39 26.5V19.5C39 23.09 32.28 26 24 26C15.72 26 9 23.09 9 19.5Z"
        fill="#ffffff"
        fillOpacity="0.88"
      />
      {/* Top cylinder body */}
      <path
        d="M9 11.5V17.5C9 21.09 15.72 24 24 24C32.28 24 39 21.09 39 17.5V11.5C39 15.09 32.28 18 24 18C15.72 18 9 15.09 9 11.5Z"
        fill="#ffffff"
      />
      {/* Top ellipse cap */}
      <ellipse cx="24" cy="11.5" rx="15" ry="6" fill="#e0f2fe" />
      <ellipse cx="24" cy="11.2" rx="11.2" ry="3.8" fill="#ffffff" fillOpacity="0.85" />
      {/* Subtle data slots */}
      <rect x="14.5" y="20.2" width="6" height="2" rx="1" fill="#0f766e" fillOpacity="0.35" />
      <rect x="14.5" y="29.2" width="6" height="2" rx="1" fill="#0f766e" fillOpacity="0.3" />
      {/* Live emerald status badge */}
      <circle cx="36.8" cy="36.2" r="6.4" fill="#064e3b" fillOpacity="0.24" />
      <circle cx="36.8" cy="36.2" r="5.3" fill="#34d399" />
      <path
        d="M34.4 36.3L36 37.9L39.3 34.5"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Aggregate quarry mound with stacked rocks and emerald reconciliation checkmark */
export function CrushersAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Ground line */}
      <rect x="6" y="38.5" width="36" height="2.6" rx="1.3" fill="#ffffff" fillOpacity="0.34" />
      {/* Back peak */}
      <path
        d="M21 36L31.5 14.5C32.3 12.8 34.7 12.8 35.5 14.5L43 36H21Z"
        fill="#ffffff"
        fillOpacity="0.58"
      />
      {/* Main quarry mountain */}
      <path
        d="M6.5 36L19 11.5C19.9 9.7 22.5 9.7 23.4 11.5L36 36H6.5Z"
        fill="#ffffff"
      />
      {/* Snow/highlight ridge facet */}
      <path
        d="M21.2 12.8L16.5 22L19.8 20.4L22.5 23L25.5 20L21.2 12.8Z"
        fill="#a7f3d0"
        fillOpacity="0.88"
      />
      {/* Aggregate pebbles */}
      <circle cx="14.5" cy="31.5" r="2.1" fill="#047857" fillOpacity="0.28" />
      <circle cx="20.5" cy="32.5" r="1.7" fill="#047857" fillOpacity="0.22" />
      <circle cx="25.5" cy="30.8" r="1.4" fill="#047857" fillOpacity="0.24" />
      {/* Live reconciliation check badge */}
      <circle cx="37" cy="35" r="6.4" fill="#064e3b" fillOpacity="0.28" />
      <circle cx="37" cy="35" r="5.3" fill="#fbbf24" />
      <path
        d="M34.6 35.1L36.2 36.7L39.5 33.3"
        stroke="#064e3b"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Warehouse / stockpile depot icon with pitched roof, open bay, sand/gravel mound, and teal badge */
export function WarehousesAppIcon({ className = 'w-8 h-8 sm:w-9 sm:h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Ground line */}
      <rect x="6" y="38.5" width="36" height="2.6" rx="1.3" fill="#ffffff" fillOpacity="0.34" />
      {/* Roof */}
      <path
        d="M6.5 21.5L24 9.5L41.5 21.5C42.3 22.1 42 23.4 41 23.4H7C6 23.4 5.7 22.1 6.5 21.5Z"
        fill="#ffffff"
      />
      {/* Depot body */}
      <path
        d="M9.5 23.4H38.5V36.8C38.5 37.9 37.6 38.8 36.5 38.8H11.5C10.4 38.8 9.5 37.9 9.5 36.8V23.4Z"
        fill="#ffffff"
        fillOpacity="0.9"
      />
      {/* Open bay doorway */}
      <rect x="15.5" y="25.8" width="17" height="13" rx="2" fill="#0f766e" fillOpacity="0.24" />
      {/* Stacked material mound inside bay */}
      <path
        d="M17 38.8L22.2 30.8C22.8 29.9 24.2 29.9 24.8 30.8L31 38.8H17Z"
        fill="#fde68a"
      />
      <circle cx="23.5" cy="34.2" r="1.1" fill="#d97706" fillOpacity="0.55" />
      <circle cx="26.3" cy="36.2" r="1" fill="#d97706" fillOpacity="0.45" />
      {/* Accent bar on top roof */}
      <rect x="19" y="18.2" width="10" height="2.4" rx="1.2" fill="#5eead4" />
    </svg>
  )
}
