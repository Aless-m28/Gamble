import { memo } from 'react';
import type { PaylineDef } from '../../slots/types';

interface PaylineDiagramProps {
  lines: readonly PaylineDef[];
  /** Nombre de lignes actives (les premières). */
  activeCount: number;
  /** Lignes gagnantes à mettre en évidence (optionnel). */
  highlightIds?: number[];
  className?: string;
}

const YS = [7, 21, 35];

/**
 * Schéma d'une ou plusieurs lignes de paiement (SVG), 3 ou 5 rouleaux selon la
 * machine. Les lignes actives sont dorées, les lignes gagnantes clignotent.
 */
const PaylineDiagram = memo(function PaylineDiagram({ lines, activeCount, highlightIds = [], className }: PaylineDiagramProps) {
  const reels = Math.max(3, ...lines.map((line) => line.rows.length));
  const xs = Array.from({ length: reels }, (_, i) => 10 + i * 20);
  return (
    <svg viewBox={`0 0 ${reels * 20} 42`} className={className} aria-hidden="true">
      {YS.flatMap((y, row) =>
        xs.map((x, reel) => (
          <rect
            key={`${reel}-${row}`}
            x={x - 8}
            y={y - 5.5}
            width="16"
            height="11"
            rx="2.5"
            fill="rgba(255,255,255,0.05)"
            stroke="rgba(212,175,55,0.28)"
            strokeWidth="0.8"
          />
        )),
      )}
      {lines.map((line, index) => {
        const active = index < activeCount;
        const highlighted = highlightIds.includes(line.id);
        const points = line.rows.map((row, reel) => `${xs[reel]},${YS[row]}`).join(' ');
        return (
          <polyline
            key={line.id}
            points={points}
            fill="none"
            stroke={highlighted ? '#ffe08a' : active ? '#f7dc8a' : 'rgba(244,238,226,0.18)'}
            strokeWidth={highlighted ? 2.6 : active ? 1.9 : 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={active ? undefined : '2 2'}
            className={highlighted ? 'payline-diagram__win' : undefined}
          />
        );
      })}
    </svg>
  );
});

export default PaylineDiagram;
