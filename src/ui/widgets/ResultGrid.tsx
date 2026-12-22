import type { CSSProperties } from 'react';
import { winningCells, type SpinOutcome } from '../../slots/resolveSpin';
import type { SlotGrid, SlotMachineConfig } from '../../slots/types';
import SymbolIcon from './SymbolIcon';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

interface ResultGridProps {
  config: SlotMachineConfig;
  /** Résultat du dernier tour (absent en aperçu au repos). */
  outcome?: SpinOutcome | null;
  /** Grille à afficher quand il n'y a pas encore de résultat (aperçu 2D). */
  grid?: SlotGrid;
  /** Affiche les cadres dorés des cellules gagnantes (phase résultat). */
  showWins?: boolean;
}

/**
 * Grille du dernier tour (3 ou 5 rouleaux) : les 3 rangées (haut, milieu, bas)
 * sont toujours affichées, avec les cellules gagnantes mises en évidence.
 * Les colonnes sont les rouleaux, les rangées vont du haut vers le bas.
 */
export default function ResultGrid({ config, outcome, grid, showWins = true }: ResultGridProps) {
  const lang = usePolish((s) => s.lang);
  const activeGrid = outcome?.grid ?? grid ?? config.strips.map((_, reel) => config.strips[reel] ?? []);
  const wins = showWins && outcome ? winningCells(outcome) : new Map<string, number[]>();
  const artOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.art ?? 'star';
  const colorOf = (symbolId: string) => config.symbols.find((s) => s.id === symbolId)?.color ?? '#f4eee2';
  const columns = activeGrid.length || config.reels;
  const rows = activeGrid[0]?.length ?? 3;
  const jackpot = Boolean(outcome?.jackpotHit);

  return (
    <div
      className="result-grid"
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
      aria-label={L(lang, 'Dernier résultat des rouleaux', 'Last reel result')}
    >
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: columns }).map((__, reel) => {
          const symbol = activeGrid[reel]?.[row] ?? '';
          const win = wins.get(`${reel}-${row}`);
          const isWin = Boolean(win && win.length > 0);
          return (
            <div
              key={`${reel}-${row}`}
              className={`result-grid__cell${isWin ? ' is-win' : ''}${jackpot && row === 1 ? ' is-jackpot' : ''}`}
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
