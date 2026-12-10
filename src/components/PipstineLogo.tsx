export function PipstineLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="pipstine-bg"
          x1="4"
          y1="2"
          x2="32"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#070A10" />
        </linearGradient>
        <linearGradient
          id="pipstine-accent"
          x1="8"
          y1="8"
          x2="28"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="9"
        fill="url(#pipstine-bg)"
        stroke="#1E2B45"
        strokeWidth="1.5"
      />
      {/* Left precision caliper / stem */}
      <rect x="9.5" y="9" width="3" height="18" rx="1.5" fill="url(#pipstine-accent)" />
      {/* Precision P-loop & calibrated pip measure */}
      <path
        d="M12.5 10.5H19.5C22.8137 10.5 25.5 13.0744 25.5 16.25C25.5 19.4256 22.8137 22 19.5 22H12.5"
        stroke="url(#pipstine-accent)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Calibrated tick bars */}
      <rect x="16" y="14.9" width="5.5" height="2.6" rx="1.3" fill="#93C5FD" />
      <rect x="16" y="24.5" width="9.5" height="2.4" rx="1.2" fill="#3B82F6" fillOpacity="0.6" />
    </svg>
  );
}
