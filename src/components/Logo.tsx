/** Logo du site : trois bâtiments sur un même socle (le patrimoine et sa programmation). */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#1f3550" />
      <path fill="#f2f6fa" d="M12 30l8-7 8 7v20H12z" />
      <path fill="#5cc2b6" d="M30 14h13v36H30z" />
      <path fill="#f2c14e" d="M45 26h8v24h-8z" />
      <path fill="#1f3550" d="M17 35h6v6h-6zm17-15h5v5h-5zm0 10h5v5h-5zm0 10h5v5h-5z" />
      <rect x="10" y="50" width="45" height="3" rx="1.5" fill="#f2f6fa" />
    </svg>
  );
}
