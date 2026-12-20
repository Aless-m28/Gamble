import { useId } from 'react';

/**
 * Phase 32 — Emblème de la maison : couronne ciselée dans un écu de diamant.
 * SVG vectoriel, dégradés or, lisible à toutes les tailles (menu, HUD, banque).
 */
export default function RoyalCrest({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const gold = `rgba-${id}`;
  const shine = `shine-${id}`;
  return (
    <svg className={`crest ${className}`} viewBox="0 0 64 72" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2c4" />
          <stop offset="0.35" stopColor="#f2cd72" />
          <stop offset="0.7" stopColor="#c2912f" />
          <stop offset="1" stopColor="#7e5a17" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffeab0" />
          <stop offset="0.5" stopColor="#d4a53c" />
          <stop offset="1" stopColor="#8b641d" />
        </linearGradient>
      </defs>
      {/* Écu en losange */}
      <path
        d="M32 3 L58 20 L58 44 L32 69 L6 44 L6 20 Z"
        fill="rgba(14,10,20,0.72)"
        stroke={`url(#${gold})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M32 9 L52 22 L52 42 L32 61 L12 42 L12 22 Z"
        fill="none"
        stroke={`url(#${shine})`}
        strokeWidth="0.9"
        opacity="0.65"
      />
      {/* Couronne */}
      <path
        d="M17 43 L15.5 27 L23.5 34 L32 19 L40.5 34 L48.5 27 L47 43 Z"
        fill={`url(#${gold})`}
        stroke="#5c3f10"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <rect x="17" y="44.5" width="30" height="4.4" rx="2" fill={`url(#${shine})`} stroke="#5c3f10" strokeWidth="0.7" />
      <circle cx="15.5" cy="25.6" r="2" fill="#fff0bc" />
      <circle cx="32" cy="17.4" r="2.3" fill="#fff0bc" />
      <circle cx="48.5" cy="25.6" r="2" fill="#fff0bc" />
      <circle cx="24" cy="47" r="1.1" fill="#7a1024" />
      <circle cx="32" cy="47" r="1.3" fill="#7a1024" />
      <circle cx="40" cy="47" r="1.1" fill="#7a1024" />
      {/* Éclat central */}
      <path d="M32 52 L34 55 L32 58 L30 55 Z" fill="#fff0bc" opacity="0.9" />
    </svg>
  );
}
