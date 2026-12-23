/** A lens with a rising line through it. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <circle cx="24" cy="24" r="18.5" stroke="var(--gold)" strokeWidth="2.5" />
    <path d="M10 31.5 19 24l6.5 5L38.5 15" stroke="var(--accent)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
