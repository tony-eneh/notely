const JOYPINNESS_URL =
  "https://joypinness.com/?utm_source=notely&utm_medium=referral&utm_campaign=product-footer";

/**
 * Footer credit: "Built by [mark] Joypinness". The mark is the monotone weave
 * and uses currentColor, so it follows the link's muted and hover colours.
 */
export function JoypinnessCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-1.5 text-sm text-muted-foreground ${className}`}>
      <span>Built by</span>
      <a
        href={JOYPINNESS_URL}
        target="_blank"
        rel="noopener"
        className="inline-flex min-h-[44px] items-center gap-1.5 transition-colors hover:text-foreground"
      >
        <svg
          viewBox="0 0 100 100"
          width="16"
          height="16"
          fill="currentColor"
          aria-hidden="true"
          focusable="false"
          className="shrink-0"
        >
          <rect x="26" y="10" width="16" height="80" />
          <rect x="58" y="10" width="16" height="80" />
          <rect x="10" y="26" width="13.44" height="16" />
          <rect x="44.56" y="26" width="45.44" height="16" />
          <rect x="10" y="58" width="45.44" height="16" />
          <rect x="76.56" y="58" width="13.44" height="16" />
        </svg>
        Joypinness
      </a>
    </p>
  );
}
