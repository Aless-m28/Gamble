import { useEffect, useRef, useState } from 'react';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed } from '../../slots/rng';
import {
  companionReaction,
  createCompanions,
  settleCompanions,
  type Companion,
} from '../../games/tableCompanions';
import { tableLimitsFor, useTableStore, type TableGameKind } from '../../games/tableStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { audio } from '../../audio';

/**
 * Phase 18 — Joueurs IA autour de la table : mises plausibles, temps de
 * réflexion, gains et pertes, réactions (soupir, exclamation, applaudissement)
 * et départ quand le tapis est vide. Le résultat de la roulette est le numéro
 * réellement sorti : aucun joueur ne triche.
 */
export default function TableCompanions({ kind }: { kind: TableGameKind }) {
  const lang = usePolish((s) => s.lang);
  const tableId = useTableStore((s) => s.tableId);
  const roundToken = useTableStore((s) => s.roundToken);
  const rouletteResult = useTableStore((s) => s.rouletteResult);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const rngRef = useRef(createRng(randomSeed()));
  const lastToken = useRef(0);
  const limits = tableLimitsFor(kind);

  useEffect(() => {
    rngRef.current = createRng(randomSeed());
    lastToken.current = 0;
    setCompanions(createCompanions(tableId ?? kind, rngRef.current, limits));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId, kind]);

  useEffect(() => {
    if (roundToken === 0 || roundToken === lastToken.current || companions.length === 0) return;
    lastToken.current = roundToken;
    const rng = rngRef.current;
    // Temps de réflexion : les joueurs IA observent la table avant de réagir.
    setCompanions((list) => list.map((c) => (c.mood === 'busted' ? c : { ...c, mood: 'thinking', reaction: null })));
    const delay = 500 + Math.floor(rng() * 700);
    const id = window.setTimeout(() => {
      const resultNumber = kind === 'roulette' ? rouletteResult?.result : undefined;
      setCompanions((list) => {
        const next = settleCompanions(kind, list, rng, limits, resultNumber);
        const wow = next.some((c) => c.mood === 'won');
        if (wow) audio.chip();
        return next;
      });
    }, delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundToken, kind]);

  const visible = companions.filter((c) => c.mood !== 'busted' || c.bustRounds === 0);

  return (
    <aside className="companions" aria-label={L(lang, 'Joueurs autour de la table', 'Players at the table')}>
      <span className="companions__title">{L(lang, 'Joueurs à la table', 'Players at the table')}</span>
      <div className="companions__list">
        {visible.map((c) => (
          <div key={c.id} className={`companion companion--${c.mood}`}>
            <span className="companion__avatar" aria-hidden="true">
              {c.initials}
            </span>
            <span className="companion__body">
              <span className="companion__name">
                {c.name} <em>{msg(lang, c.archetype)}</em>
              </span>
              <span className="companion__stack">
                {formatChips(c.stack)} RC
                {c.bet > 0 && c.mood !== 'busted' ? ` · ${L(lang, 'mise', 'bet')} ${formatChips(c.bet)} RC` : ''}
              </span>
              {c.mood === 'thinking' && <span className="companion__reaction">{L(lang, 'réfléchit…', 'thinking…')}</span>}
              {c.mood === 'busted' && <span className="companion__reaction">{L(lang, 'quitte la table', 'leaves the table')}</span>}
              {c.reaction && c.mood !== 'thinking' && c.mood !== 'busted' && (
                <span className="companion__reaction">{companionReaction(c.reaction, lang)}</span>
              )}
              {c.lastNet !== 0 && c.mood !== 'thinking' && c.mood !== 'busted' && (
                <span className={`companion__net${c.lastNet > 0 ? ' is-up' : ' is-down'}`}>
                  {c.lastNet > 0 ? '+' : '−'}
                  {formatChips(Math.abs(c.lastNet))} RC
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}
