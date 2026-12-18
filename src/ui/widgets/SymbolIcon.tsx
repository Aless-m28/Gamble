import type { SymbolArt } from '../../slots/types';

interface SymbolIconProps {
  art: SymbolArt;
  className?: string;
  title?: string;
}

/**
 * Icônes vectorielles des symboles (SVG, couleur héritée de `currentColor`).
 * Utilisées par la grille de résultat, la table de paiement et l'historique.
 */
export default function SymbolIcon({ art, className, title }: SymbolIconProps) {
  const label = title ? <title>{title}</title> : null;
  const common = { viewBox: '0 0 64 64', className, 'aria-hidden': title ? undefined : true, role: title ? 'img' : undefined } as const;
  return (
    <svg {...common}>
      {label}
      {renderArt(art)}
    </svg>
  );
}

function renderArt(art: SymbolArt) {
  switch (art) {
    case 'seven':
      return <path d="M13 11h38v10L34 55H21l16-33H13z" fill="currentColor" />;
    case 'star':
      return <polygon points="32,5 39.5,24 59,25 43.5,37.5 48.5,57 32,46 15.5,57 20.5,37.5 5,25 24.5,24" fill="currentColor" />;
    case 'diamond':
      return (
        <>
          <polygon points="32,4 57,23 32,60 7,23" fill="currentColor" />
          <path d="M7 23h50M20 23L32 4l12 19M20 23l12 37 12-37" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
        </>
      );
    case 'club':
      return (
        <>
          <circle cx="32" cy="20" r="12" fill="currentColor" />
          <circle cx="18" cy="35" r="11" fill="currentColor" />
          <circle cx="46" cy="35" r="11" fill="currentColor" />
          <path d="M28 36h8l5 21h-6l-3-9-3 9h-6z" fill="currentColor" />
        </>
      );
    case 'spade':
      return <path d="M32 5C40 16 56 24 56 36c0 8-8 11-13 6l4 15H17l4-15c-5 5-13 2-13-6C8 24 24 16 32 5z" fill="currentColor" />;
    case 'heart':
      return <path d="M32 57C10 41 5 26 14 16c6-6 14-4 18 3 4-7 12-9 18-3 9 10 4 25-18 41z" fill="currentColor" />;
    case 'crown':
      return (
        <>
          <polygon points="8,48 4,15 20,30 32,6 44,30 60,15 56,48" fill="currentColor" />
          <rect x="10" y="51" width="44" height="7" rx="2" fill="currentColor" />
        </>
      );
    case 'coin':
      return (
        <>
          <circle cx="32" cy="32" r="26" fill="currentColor" />
          <circle cx="32" cy="32" r="19" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="3" />
          <polygon points="32,20 36,29 46,30 38,37 40,46 32,41 24,46 26,37 18,30 28,29" fill="rgba(255,255,255,0.65)" />
        </>
      );
    case 'moon':
      return <path d="M42 6a26 26 0 1 0 16 44A22 22 0 0 1 42 6z" fill="currentColor" />;
    case 'bell':
      return (
        <>
          <path d="M32 6c11 0 14 10 15 22l3 15H14l3-15c1-12 4-22 15-22z" fill="currentColor" />
          <rect x="10" y="44" width="44" height="6" rx="3" fill="currentColor" />
          <circle cx="32" cy="55" r="5" fill="currentColor" />
        </>
      );
    case 'scarab':
      return (
        <>
          <ellipse cx="32" cy="36" rx="13" ry="19" fill="currentColor" />
          <circle cx="32" cy="14" r="7" fill="currentColor" />
          <path d="M32 20v32" stroke="rgba(0,0,0,0.35)" strokeWidth="2.5" />
        </>
      );
    case 'skull':
      return (
        <>
          <path d="M32 5C18 5 9 16 9 28c0 8 4 13 9 16v9c0 3 2 5 5 5h18c3 0 5-2 5-5v-9c5-3 9-8 9-16C55 16 46 5 32 5z" fill="currentColor" />
          <circle cx="22" cy="29" r="6" fill="#140a06" />
          <circle cx="42" cy="29" r="6" fill="#140a06" />
          <path d="M32 36l-4 7h8z" fill="#140a06" />
          <path d="M24 50v8M32 50v8M40 50v8" stroke="#140a06" strokeWidth="2.5" />
        </>
      );
    case 'bolt':
      return <polygon points="38,3 10,36 28,36 22,61 54,25 35,25" fill="currentColor" />;
    case 'eye':
      return (
        <>
          <path d="M4 32c8-13 17-19 28-19s20 6 28 19c-8 13-17 19-28 19S12 45 4 32z" fill="currentColor" />
          <circle cx="32" cy="32" r="11" fill="#140a06" />
          <circle cx="28" cy="28" r="3.5" fill="rgba(255,255,255,0.85)" />
        </>
      );
    case 'leaf':
      return (
        <>
          <path d="M10 54C6 30 22 10 56 8c2 32-16 50-40 46z" fill="currentColor" />
          <path d="M12 52C24 40 36 28 50 14" stroke="rgba(0,0,0,0.3)" strokeWidth="3" fill="none" />
        </>
      );
    case 'ankh':
      return (
        <>
          <ellipse cx="32" cy="18" rx="10" ry="13" fill="none" stroke="currentColor" strokeWidth="7" />
          <rect x="27" y="28" width="10" height="31" rx="2" fill="currentColor" />
          <rect x="14" y="28" width="36" height="8" rx="2" fill="currentColor" />
        </>
      );
    case 'key':
      return (
        <>
          <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" strokeWidth="7" />
          <rect x="27" y="24" width="8" height="36" rx="2" fill="currentColor" />
          <rect x="31" y="44" width="16" height="7" rx="2" fill="currentColor" />
          <rect x="31" y="32" width="11" height="7" rx="2" fill="currentColor" />
        </>
      );
    case 'sun':
      return (
        <>
          <circle cx="32" cy="32" r="13" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="5" strokeLinecap="round">
            <path d="M32 4v9M32 51v9M4 32h9M51 32h9M12 12l6 6M46 46l6 6M52 12l-6 6M18 46l-6 6" />
          </g>
        </>
      );
    case 'anchor':
      return (
        <>
          <circle cx="32" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="5" />
          <rect x="29" y="16" width="6" height="42" rx="2" fill="currentColor" />
          <rect x="19" y="23" width="26" height="6" rx="2" fill="currentColor" />
          <path d="M10 36c2 14 11 22 22 22s20-8 22-22h-7c-2 9-7 15-15 15s-13-6-15-15z" fill="currentColor" />
        </>
      );
    default:
      return <circle cx="32" cy="32" r="20" fill="currentColor" />;
  }
}
