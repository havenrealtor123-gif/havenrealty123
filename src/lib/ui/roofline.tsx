/** Haven's signature: a double roofline. Used by the logo, the empty states and the promo card. */
export function HavenMark() {
  return (
    <svg className="haven-mark" viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="haven-mark-roof" d="M4 19 20 6l16 13" strokeWidth="2.6" />
      <path className="haven-mark-house" d="M9 22v12h22V22L20 13.2z" strokeWidth="2" />
      <path className="haven-mark-door" d="M20 34v-8" strokeWidth="2.6" />
    </svg>
  );
}

/** A quiet skyline of roofs, drawn in one stroke. */
export function Roofline({ className = '' }: { className?: string }) {
  return (
    <svg className={`roofline ${className}`} viewBox="0 0 220 56" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path pathLength={1} d="M2 54h26V34l20-16 20 16v20h14V26l30-22 30 22v28h14V38l18-14 18 14v16h26" />
    </svg>
  );
}
