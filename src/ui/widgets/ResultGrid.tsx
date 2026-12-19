import type { CSSProperties } from 'react';
import { winningCells, type SpinOutcome } from '../../slots/resolveSpin';
import type { SlotMachineConfig } from '../../slots/types';
import SymbolIcon from './SymbolIcon';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

interface ResultGridProps {
  config: SlotMachineConfig;
  outcome: SpinOutcome;
  /** Affiche les cadres dorés des cellules gagnantes (phase résultat). */
  showWins: boolean;
}

/**
 * Grille du dernier tour (3 ou 5 rouleaux) : symboles et cellules gagnantes.
 * Les colonnes sont les rouleaux, les rangées vont du haut vers le bas.
 */
export default function ResultGrid({ config, outcome, showWins }: ResultGridProps) {
  const lang = usePolish((s) => s.lang);
  const wins = showWins ? winningCells(outcome) : new Map<string, number[]>();
  const artOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.art ?? 'star';
  const colorOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.color ?? '#f4eee2';
  const columns = outcome.grid.length || config.reels;
  const rows = outcome.grid[0]?.length ?? 3;

  return (
    <div
      className="result-grid"
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
      aria-label={L(lang, 'Dernier résultat des rouleaux', 'Last reel result')}
    >
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: columns }).map((__, reel) => {
          const symbol = outcome.grid[reel]?.[row] ?? '';
          const win = wins.get(`${reel}-${row}`);
          const isWin = Boolean(win && win.length > 0);
          return (
            <div
              key={`${reel}-${row}`}
              className={`result-grid__cell${isWin ? ' is-win' : ''}${outcome.jackpotHit && row === 1 ? ' is-jackpot' : ''}`}
              style={{ '--cell-color': colorOf(symbol) } as CSSProperties}
              title={msg(lang, config.symbols.find((s) => s.id === symbol)?.label ?? symbol)}
            >
              <SymbolIcon art={artOf(symbol)} className="result-grid__icon" />
            </div>
          );
        }),
      )}
    </div>
  );
}
