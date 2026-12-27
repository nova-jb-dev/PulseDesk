interface PulseDeskLogoProps {
  className?: string;
  hasOverdue?: boolean;
}

/**
 * Crisp theme-aware PulseDesk SVG mark matching the official brand pack.
 * Adapts ring/wedge colors to Dark & Light themes, and shifts the top-right
 * pulse dot to warm amber when items are overdue.
 */
export function PulseDeskLogo({
  className = 'h-6 w-6',
  hasOverdue = false,
}: PulseDeskLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 96 96"
      className={className}
      aria-hidden="true"
    >
      <g transform="translate(-1.880 -4.603) scale(1.0681)">
        <path
          d="M77.61 40.74A38 38 0 1 1 55.26 18.39A20.8 20.8 0 0 0 58.67 31.50A28 28 0 1 0 64.50 37.33A20.8 20.8 0 0 0 77.61 40.74Z"
          className="fill-[#0a0d14] dark:fill-[#f3f7fc]"
        />
        <path
          d="M42 54V32A22 22 0 0 1 61 65Z"
          className="fill-[#0e7490] dark:fill-[#22d3ee]"
        />
        <circle
          cx="76"
          cy="20"
          r="13.5"
          className={
            hasOverdue
              ? 'fill-[var(--pd-overdue-dot)]'
              : 'fill-[#0e7490] dark:fill-[#22d3ee]'
          }
        />
      </g>
    </svg>
  );
}
