import { useId } from "react";

/** Chip EMV de cartão (contatos dourados) e o símbolo de pagamento por aproximação. Só decorativo. */
export function CardChip({ className }: { className?: string }) {
  const id = useId();
  return <svg className={className} viewBox="0 0 46 34" aria-hidden focusable="false">
    <defs>
      <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6e3a8" />
        <stop offset="0.45" stopColor="#d6b25e" />
        <stop offset="0.7" stopColor="#b8913f" />
        <stop offset="1" stopColor="#ecd38c" />
      </linearGradient>
    </defs>
    <rect x="0.75" y="0.75" width="44.5" height="32.5" rx="6" fill={`url(#${id}-gold)`} stroke="#7d6125" strokeOpacity="0.45" strokeWidth="1.5" />
    <g fill="none" stroke="#6f5420" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round">
      {/* contatos laterais */}
      <path d="M1 11.5h11.5M1 22.5h11.5M33.5 11.5H45M33.5 22.5H45" />
      {/* contato central */}
      <rect x="15" y="7" width="16" height="20" rx="3.5" />
      <path d="M12.5 4.5c1.6 1 2.5 2.4 2.5 4M12.5 29.5c1.6-1 2.5-2.4 2.5-4M33.5 4.5c-1.6 1-2.5 2.4-2.5 4M33.5 29.5c-1.6-1-2.5-2.4-2.5-4M23 1v6M23 27v6" />
    </g>
  </svg>;
}

export function Contactless({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M7.5 8.5a5 5 0 0 1 0 7" />
    <path d="M11 6a9 9 0 0 1 0 12" />
    <path d="M14.5 3.5a13 13 0 0 1 0 17" />
  </svg>;
}
