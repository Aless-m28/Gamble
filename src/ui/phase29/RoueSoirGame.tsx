import { useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { useSessionStore } from '../../economy/session';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../../games/phase20/careerStore';
import { createRng, randomSeed } from '../../slots/rng';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { isGrandSoir } from '../../games/phase29/grandSoir';
import { ROUE_SOIR_STAKE, spinRoueSoir, roueSoirSectorLabel, type RoueSoirSpin } from '../../games/phase29/roueSoir';

/** Phase 30 — Roue du Grand Soir : disponible seulement pendant Le Grand Soir. */
export default function RoueSoirGame() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [spin, setSpin] = useState<RoueSoirSpin | null>(null);
  const [notice, setNotice] = useState('');
  const active = isGrandSoir();

  const play = () => {
    audio.unlock();
    if (!isGrandSoir()) {
      setNotice(L(lang, 'La Roue du Grand Soir n’ouvre qu’entre 20 h et 23 h.', 'The Grand Soir wheel only opens between 20:00 and 23:00.'));
      return;
    }
    if (!bankStake(ROUE_SOIR_STAKE)) {
      setNotice(L(lang, 'Solde insuffisant.', 'Not enough balance.'));
      return;
    }
    const r = spinRoueSoir(createRng(randomSeed()), ROUE_SOIR_STAKE);
    if (r.returned > 0) bankCredit(r.returned, 'Roue du Grand Soir · gain', 'bonus');
    useSessionStore.getState().record(ROUE_SOIR_STAKE, r.returned);
    useCareerStore.getState().recordRoue({ net: r.net });
    useProfile.getState().recordGame({
      game: 'roue-soir',
      label: 'Roue du Grand Soir',
      bet: ROUE_SOIR_STAKE,
      win: r.returned,
      detail: r.multiplier > 0 ? `Roue du Grand Soir · secteur ${r.sector + 1} · ${roueSoirSectorLabel(r.multiplier)}` : `Roue du Grand Soir · secteur ${r.sector + 1} · perdu`,
    });
    setSpin(r);
    setNotice(r.net > 0
      ? L(lang, `Gagné : +${formatChips(r.net)} RC nets (×${r.multiplier}).`, `Won: +${formatChips(r.net)} net RC (×${r.multiplier}).`)
      : L(lang, `Perdu : -${formatChips(ROUE_SOIR_STAKE)} RC.`, `Lost: -${formatChips(ROUE_SOIR_STAKE)} RC.`));
    audio.chip();
  };

  return (
    <div className="p29-card" data-testid="roue-soir-game">
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Roue du Grand Soir · Phase 30', 'Grand Soir wheel · Phase 30')}</p>
          <h3>{L(lang, 'Roue du Grand Soir : 12 secteurs, mise de 20 RC', 'Grand Soir wheel: 12 sectors, 20 RC stake')}</h3>
        </div>
      </div>
      <p className="p19-text">
        {L(lang, 'Secteurs : ×0 (perdu), ×0,5 (10 RC), ×1 (20 RC), ×2 (40 RC), ×3 (60 RC). Retour théorique : 91,67 %. Ouverte de 20 h à 23 h.', 'Sectors: ×0 (lost), ×0.5 (10 RC), ×1 (20 RC), ×2 (40 RC), ×3 (60 RC). Theoretical return: 91.67%. Open from 20:00 to 23:00.')}
      </p>
      <p className="p19-sub" data-testid="roue-soir-state">{active ? L(lang, 'Le Grand Soir est actif : la roue est ouverte.', 'The Grand Soir is active: the wheel is open.') : L(lang, 'Hors du Grand Soir : la roue est fermée (ouvre à 20 h).', 'Outside the Grand Soir: the wheel is closed (opens at 20:00).')}</p>
      <div className="p19-actions">
        <button type="button" className="btn btn--gold" disabled={!active} onClick={play}>{L(lang, `Lancer la roue · ${ROUE_SOIR_STAKE} RC`, `Spin the wheel · ${ROUE_SOIR_STAKE} RC`)}</button>
        <span className="p19-sub">{L(lang, `Solde : ${formatChips(balance)} RC`, `Balance: ${formatChips(balance)} RC`)}</span>
      </div>
      {notice && <p className="p19-notice" role="status">{notice}</p>}
      {spin && (
        <p className="p19-sub" data-testid="roue-soir-result">{L(lang, `Secteur ${spin.sector + 1}/12 · ${roueSoirSectorLabel(spin.multiplier)} · retour ${formatChips(spin.returned)} RC`, `Sector ${spin.sector + 1}/12 · ${roueSoirSectorLabel(spin.multiplier)} · return ${formatChips(spin.returned)} RC`)}</p>
      )}
    </div>
  );
}
