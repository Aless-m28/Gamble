import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { L } from '../../polish/polish';
import { rtpLine } from '../../games/rtp';
import { ASTRAL_CASCADE_CONFIG } from '../../data/machines/astralCascade';
import { astralCascadeMultiplier } from '../../games/p12/astralCascade';
import { useAstralCascade, type AstralCascadeOutcome } from '../../games/p12/astralStore';
import type { CascadeGrid } from '../../games/p12/games';

const SYMBOL_EMOJI: Record<string, string> = { ankh: '☥', comete: '☄️', cristal: '💎', planete: '🪐', etoile: '⭐' };

/** Phase 14 — Interface dédiée de la machine « Cascade Astrale 243 » (ouverte depuis le GLB astral_cascade_slot). */
export default function AstralCascadeGame({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const balance = useBankBalance();
  const log = useAstralCascade((s) => s.log);
  const plays = useAstralCascade((s) => s.plays);
  const bestCascade = useAstralCascade((s) => s.bestCascade);
  const jackpots = useAstralCascade((s) => s.jackpots);
  const [bet, setBet] = useState(ASTRAL_CASCADE_CONFIG.defaultBet);
  const [last, setLast] = useState<AstralCascadeOutcome | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const play = () => {
    const res = useAstralCascade.getState().play(bet);
    setLast(res);
    setNotice(res.ok ? null : res.error ?? null);
  };

  const grid: CascadeGrid = last?.grid && last.grid.length > 0
    ? last.grid
    : ASTRAL_CASCADE_CONFIG.grid.cols ? Array.from({ length: ASTRAL_CASCADE_CONFIG.grid.cols }, () => Array.from({ length: ASTRAL_CASCADE_CONFIG.grid.rows }, () => '')) : [];

  return (
    <div className="modal modal--p12" role="dialog" aria-modal="true" aria-labelledby="astral-cascade-title">
      <div className="modal__card modal__card--wide p12-card astral-card">
        <p className="modal__eyebrow">{L(lang, 'Royale Casino · Phase 14 · Salon Astral', 'Royale Casino · Phase 14 · Astral Lounge')}</p>
        <h2 id="astral-cascade-title" className="modal__title">{L(lang, '🪐 Cascade Astrale 243', '🪐 Astral Cascade 243')}</h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="polish-hint">{L(lang, 'Machine à sous du Salon Astral : 5 rouleaux, 3 rangées, 243 façons. Chaque cascade gagnante retire les symboles, fait tomber les autres et augmente le multiplicateur (×1 → ×8). 4 cascades = jackpot cosmique. Monnaie virtuelle uniquement.', 'Astral Lounge slot machine: 5 reels, 3 rows, 243 ways. Each winning cascade removes symbols, drops the others and raises the multiplier (×1 → ×8). 4 cascades = cosmic jackpot. Virtual currency only.')}</p>

        <p className="table-rules__rtp">{rtpLine('astralCascade', lang)}</p>

        <div className="astral-grid" aria-label={L(lang, 'Grille des 5 rouleaux', '5-reel grid')}>
          {Array.from({ length: ASTRAL_CASCADE_CONFIG.grid.rows }, (_, r) => (
            <div key={r} className="astral-grid__row">
              {Array.from({ length: ASTRAL_CASCADE_CONFIG.grid.cols }, (_, c) => {
                const sym = grid[c]?.[r] ?? '';
                return (
                  <span key={c} className={`astral-cell${sym ? ' is-filled' : ''}`} title={sym ? ASTRAL_CASCADE_CONFIG.symbols.find((s) => s.id === sym)?.label ?? sym : ''}>
                    {sym ? SYMBOL_EMOJI[sym] ?? '✦' : '·'}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        {last?.ok && last.steps.length > 0 && (
          <p className="p12-meta" aria-live="polite">
            {L(lang, 'Cascades', 'Cascades')} : {last.steps.map((s) => `#${s.cascade} ×${s.multiplier} → ${s.win} RC`).join(' · ')}
          </p>
        )}

        <div className="p12-table">
          <div className="polish-row">
            <span>{L(lang, 'Mise (RC)', 'Bet (RC)')}</span>
            <div className="polish-choice">
              {ASTRAL_CASCADE_CONFIG.betSteps.map((v) => (
                <button key={v} type="button" className={`btn btn--small ${bet === v ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={bet === v} onClick={() => { audio.click(); setBet(v); }}>{v}</button>
              ))}
            </div>
          </div>
          <p className="polish-hint">
            {demoActive
              ? L(lang, `Mode démo : mise débitée du solde de démo (${formatChips(demoBalance)} RC).`, `Demo mode: bet taken from the demo balance (${formatChips(demoBalance)} RC).`)
              : L(lang, `Solde : ${formatChips(balance)} RC · multiplicateurs ${ASTRAL_CASCADE_CONFIG.multipliers.map((m) => `×${m}`).join(' ')} (max ×${astralCascadeMultiplier(ASTRAL_CASCADE_CONFIG.maxCascades)}).`, `Balance: ${formatChips(balance)} RC · multipliers ${ASTRAL_CASCADE_CONFIG.multipliers.map((m) => `×${m}`).join(' ')} (max ×${astralCascadeMultiplier(ASTRAL_CASCADE_CONFIG.maxCascades)}).`)}
          </p>
          <div className="modal__actions">
            <button type="button" className="btn btn--gold" onClick={play}>{L(lang, 'Lancer les rouleaux', 'Spin the reels')}</button>
            <span className="p12-meta">{plays} {L(lang, 'tours', 'rounds')} · {L(lang, 'record', 'best')} {bestCascade} {L(lang, 'cascade(s)', 'cascade(s)')} · {jackpots} {L(lang, 'jackpot(s)', 'jackpot(s)')}</span>
          </div>
          {notice && <p className="polish-hint" role="status">{notice}</p>}
          {last?.ok && (
            <div className={`p12-result${last.win > 0 ? ' is-win' : ''}`} role="status" aria-live="polite">
              <p>
                <strong>{last.win > 0 ? `+${last.win} RC` : '0 RC'}</strong> · {last.detail}
                {last.jackpot ? ' · 🎉 JACKPOT COSMIQUE' : ''}
                {last.cardId ? L(lang, ' · 🃏 carte d’album obtenue', ' · 🃏 album card won') : ''}
              </p>
            </div>
          )}
          {log.length > 0 && (
            <ul className="p12-log">
              {log.slice(-8).reverse().map((e) => (
                <li key={e.id}>{e.bet} → {e.win} RC · {e.cascades} cascade(s) · ×{e.maxMultiplier || 1}{e.jackpot ? ' · jackpot' : ''}{e.demo ? ' · démo' : ''}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>{L(lang, 'Fermer', 'Close')}</button>
        </div>
      </div>
    </div>
  );
}
