/** Header icons lucide has no match for; sized like lucide's (24-unit box). The frog is FrogIcon in Logo.tsx. */
export function StairsIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d="M4.7 18.8h4.2v-4.2h4.2v-4.2h4.2V6.2h2V4.6" />
    </svg>
  );
}

export function BarsIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <rect x="3.5" y="11" width="4.9" height="8.5" rx="1.2" />
      <rect x="9.55" y="4.5" width="4.9" height="15" rx="1.2" />
      <rect x="15.6" y="13.7" width="4.9" height="5.8" rx="1.2" />
    </svg>
  );
}
