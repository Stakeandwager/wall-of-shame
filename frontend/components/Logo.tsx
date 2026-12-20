/** WOS mark: a plain wall of record courses — a ledger, not a trophy. */
export function LogoMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="3"
        fill="none"
        stroke="#c9d2da"
        strokeWidth="2"
      />
      <g fill="#c9d2da">
        <rect x="7" y="8" width="11" height="4" rx="0.5" />
        <rect x="20" y="8" width="13" height="4" rx="0.5" />
        <rect x="7" y="15" width="16" height="4" rx="0.5" />
        <rect x="25" y="15" width="8" height="4" rx="0.5" />
        <rect x="7" y="22" width="7" height="4" rx="0.5" />
        <rect x="16" y="22" width="17" height="4" rx="0.5" />
        <rect x="7" y="29" width="13" height="4" rx="0.5" opacity="0.45" />
        <rect x="22" y="29" width="11" height="4" rx="0.5" opacity="0.45" />
      </g>
    </svg>
  );
}
