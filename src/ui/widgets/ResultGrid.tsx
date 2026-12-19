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
 * Grille 3×3 du dernier tour : symboles et lignes gagnantes mises en évidence.
 * Les colonnes sont les rouleaux, les rangées vont du haut vers le bas.
 */
export default function ResultGrid({ config, outcome, showWins }: ResultGridProps) {
  const lang = usePolish((s) => s.lang);
  const wins = showWins ? winningCells(outcome) : new Map<string, number[]>();
  const artOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.art ?? 'star';
  const colorOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.color ?? '#f4eee2';

  return (
    <div className="result-grid" aria-label={L(lang, 'Dernier résultat des rouleaux', 'Last reel result')}>
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((reel) => {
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
