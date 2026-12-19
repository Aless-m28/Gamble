import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { L } from '../../polish/polish';
import { rtpLine } from '../../games/rtp';
import {
  ASTRAL_BONUS_LEVELS, ASTRAL_WHEEL_SECTORS, astralBonusLevel, astralWheelAngle,
  type AstralBonusLevelId, type AstralSectorKind,
} from '../../games/p12/astralBonus';
import { useAstralBonus, type AstralBonusOutcome } from '../../games/p12/astralStore';

const KIND_COLORS: Record<AstralSectorKind, string> = {
  gain: '#3a2f8f', mult2: '#2f7fb8', mult3: '#8f4fd0', jackpot: '#d4a53a', lost: '#3a2330', respin: '#2f8f6a',
};
const KIND_EMOJI: Record<AstralSectorKind, string> = {
  gain: '✦', mult2: '×2', mult3: '×3', jackpot: '👑', lost: '✖', respin: '↻',
};

/** Angle cible (cumulé, toujours croissant) pour amener le secteur sous le pointeur. */
function nextWheelAngle(current: number, sectorIndex: number): number {
  const seg = (Math.PI * 2) / ASTRAL_WHEEL_SECTORS.length;
  const raw = astralWheelAngle(sectorIndex);
  const targetMod = ((raw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const currentMod = ((current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let delta = targetMod - currentMod;
  if (delta < seg) delta += Math.PI * 2;
  return current + delta + Math.PI * 2 * 4;
}

/** Phase 14 — Interface dédiée du « Tour de bonus Astral » (roue GLB astral_bonus_wheel du Salon Astral). */
export default function AstralBonusWheel({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const balance = useBankBalance();
  const log = useAstralBonus((s) => s.log);
  const plays = useAstralBonus((s) => s.plays);
  const bestWin = useAstralBonus((s) => s.bestWin);
  const jackpots = useAstralBonus((s) => s.jackpots);
  const freeSpin = useAstralBonus((s) => s.freeSpin);
  const [level, setLevel] = useState<AstralBonusLevelId>('bronze');
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [last, setLast] = useState<AstralBonusOutcome | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const currentLevel = astralBonusLevel(level);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const play = () => {
    if (spinning) return;
    const res = useAstralBonus.getState().play(level);
    if (!res.ok) { setNotice(res.error ?? null); return; }
    setNotice(null);
    setLast(res);
    setSpinning(true);
    setAngle((a) => nextWheelAngle(a, res.sectorIndex));
    const duration = res.free ? 900 : 1900;
    window.setTimeout(() => {
      setSpinning(false);
      audio.chip();
      try { window.navigator.vibrate?.(60); } catch { /* vibration indisponible */ }
    }, duration);
  };

  const size = 300;
  const radius = size / 2 - 6;
  const segDeg = 360 / ASTRAL_WHEEL_SECTORS.length;
  const gradient = ASTRAL_WHEEL_SECTORS.map((s, i) => `${KIND_COLORS[s.kind]} ${i * segDeg}deg ${(i + 1) * segDeg}deg`).join(', ');

  return (
    <div className="modal modal--p12" role="dialog" aria-modal="true" aria-labelledby="astral-bonus-title">
      <div className="modal__card modal__card--wide p12-card astral-card">
        <p className="modal__eyebrow">{L(lang, 'Royale Casino · Phase 14 · Salon Astral', 'Royale Casino · Phase 14 · Astral Lounge')}</p>
        <h2 id="astral-bonus-title" className="modal__title">{L(lang, '🎡 Tour de bonus Astral', '🎡 Astral Bonus Wheel')}</h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="polish-hint">{L(lang, 'Roue de 12 secteurs : petits gains ×1,5, multi ×2 et ×3, jackpot astral, tour perdu et relance gratuite (le tour suivant ne coûte rien). 3 niveaux de mise. Monnaie virtuelle uniquement.', 'Wheel of 12 sectors: small wins ×1.5, ×2 and ×3 multipliers, astral jackpot, lost round and free respin (next round costs nothing). 3 stake levels. Virtual currency only.')}</p>
        <p className="table-rules__rtp">{rtpLine('astralBonus', lang)}</p>

        <div className="astral-wheel-wrap">
          <div className="astral-wheel-pointer" aria-hidden="true">▼</div>
          <div
            className={`astral-wheel${spinning ? ' is-spinning' : ''}`}
            style={{
              width: size, height: size, borderRadius: '50%',
              background: `conic-gradient(${gradient})`,
              transform: `rotate(${angle}rad)`,
              transitionDuration: last?.free ? '900ms' : '1900ms',
            }}
            role="img"
            aria-label={L(lang, 'Roue de 12 secteurs', '12-sector wheel')}
          >
            {ASTRAL_WHEEL_SECTORS.map((s, i) => {
              const mid = i * segDeg + segDeg / 2;
              return (
                <span
                  key={s.id}
                  className="astral-wheel__label"
                  style={{ transform: `rotate(${mid}deg) translateY(-${radius * 0.68}px) rotate(${-mid}deg)` }}
                >
                  <b>{KIND_EMOJI[s.kind]}</b>
                  <small>{s.kind === 'jackpot' ? 'Jackpot' : s.kind === 'respin' ? 'Relance' : s.kind === 'lost' ? 'Perdu' : s.kind === 'gain' ? '×1,5' : ''}</small>
                </span>
              );
            })}
            <span className="astral-wheel__hub">☄️</span>
          </div>
        </div>

        <div className="p12-table">
          <div className="polish-row">
            <span>{L(lang, 'Niveau de mise', 'Stake level')}</span>
            <div className="polish-choice">
              {ASTRAL_BONUS_LEVELS.map((l) => (
                <button key={l.id} type="button" className={`btn btn--small ${level === l.id ? 'btn--gold' : 'btn--ghost'}`} aria-pressed={level === l.id} disabled={spinning} onClick={() => { audio.click(); setLevel(l.id); setLast(null); }}>
                  {l.label[lang]}
                </button>
              ))}
            </div>
          </div>
          <p className="polish-hint">
            {freeSpin
              ? L(lang, '🎁 Relance gratuite disponible : ce tour ne débite aucune mise.', '🎁 Free respin ready: this round costs no stake.')
              : demoActive
                ? L(lang, `Mode démo : mise de ${currentLevel.bet} RC débitée du solde de démo (${formatChips(demoBalance)} RC).`, `Demo mode: ${currentLevel.bet} RC bet taken from the demo balance (${formatChips(demoBalance)} RC).`)
                : L(lang, `Solde : ${formatChips(balance)} RC · jackpot de ce niveau : ${currentLevel.jackpot} RC.`, `Balance: ${formatChips(balance)} RC · jackpot for this level: ${currentLevel.jackpot} RC.`)}
          </p>
          <div className="modal__actions">
            <button type="button" className="btn btn--gold" disabled={spinning} onClick={play}>
              {freeSpin ? L(lang, '🎁 Tourner (relance gratuite)', '🎁 Spin (free respin)') : L(lang, `Faire tourner la roue (${currentLevel.bet} RC)`, `Spin the wheel (${currentLevel.bet} RC)`)}
            </button>
            <span className="p12-meta">{plays} {L(lang, 'tours', 'rounds')} · {L(lang, 'record', 'best')} {bestWin} RC · {jackpots} {L(lang, 'jackpot(s)', 'jackpot(s)')}</span>
          </div>
          {notice && <p className="polish-hint" role="status">{notice}</p>}
          {last?.ok && !spinning && (
            <div className={`p12-result${last.win > 0 ? ' is-win' : ''}`} role="status" aria-live="polite">
              <p>
                <strong>{last.win > 0 ? `+${last.win} RC` : '0 RC'}</strong> · {last.label}
                {last.free ? L(lang, ' · relance gratuite', ' · free respin') : ''}
                {last.jackpot ? ' · 🎉 JACKPOT ASTRAL' : ''}
                {last.cardId ? L(lang, ' · 🃏 carte d’album obtenue', ' · 🃏 album card won') : ''}
              </p>
            </div>
          )}
          {log.length > 0 && (
            <ul className="p12-log">
              {log.slice(-8).reverse().map((e) => (
                <li key={e.id}>{e.label} · {e.bet} → {e.win} RC{e.free ? ' · gratuite' : ''}{e.jackpot ? ' · jackpot' : ''}{e.demo ? ' · démo' : ''}</li>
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
