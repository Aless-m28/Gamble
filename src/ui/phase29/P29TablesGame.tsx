import { useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { randomSeed, createRng } from '../../slots/rng';
import { useCareerStore } from '../../games/phase20/careerStore';
import { isGrandSoir } from '../../games/phase29/grandSoir';
import RoueSoirGame from './RoueSoirGame';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import HelpButton from '../help/HelpButton';
import { PlayingCard } from '../table/BlackjackGame';
import { PAI_GOW_LIMITS, PAI_GOW_HOUSE_RULE_FR, playPaiGow, type PaiGowRound } from '../../games/phase29/paiGow';
import { CHEMIN_LIMITS, CHEMIN_RULES_FR, createCheminShoe, playCheminCoup, shouldReshuffleChemin, type CheminCoup, type CheminSide, type CheminShoe } from '../../games/phase29/cheminDeFer';
import { cardLabel, type Card } from '../../games/poker';

type Step = { title: string; body: string; cards?: readonly Card[] };

function clampWager(v: number, lim: { min: number; max: number }, balance: number): number {
  return Math.max(lim.min, Math.min(lim.max, Math.floor(v) || lim.min, Math.max(lim.min, Math.floor(balance))));
}

/** Phase 29 — Pai Gow poker (7 cartes + joker, règle de la maison). */
export function PaiGowGame({ fromTable = false }: { fromTable?: boolean } = {}) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [wager, setWager] = useState<number>(PAI_GOW_LIMITS.min);
  const [round, setRound] = useState<PaiGowRound | null>(null);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState('');

  const play = () => {
    audio.unlock();
    const w = clampWager(wager, PAI_GOW_LIMITS, balance);
    if (!bankStake(w)) { setNotice(L(lang, 'Solde insuffisant.', 'Not enough balance.')); return; }
    const r = playPaiGow(createRng(randomSeed()));
    setRound(r);
    setStep(0);
    const profit = r.net * w;
    bankCredit(w + profit, 'Pai Gow poker · gain', 'bonus');
    useCareerStore.getState().recordPaiGow({ net: profit });
    if (fromTable) useCareerStore.getState().recordTable3d();
    setNotice(r.outcome === 'win'
      ? L(lang, `Gagné : +${formatChips(Math.round(profit))} RC nets (commission 5 % comprise).`, `Won: +${formatChips(Math.round(profit))} net RC (5% commission included).`)
      : r.outcome === 'lose'
        ? L(lang, `Perdu : -${formatChips(w)} RC.`, `Lost: -${formatChips(w)} RC.`)
        : L(lang, `Égalité : mise de ${formatChips(w)} RC rendue.`, `Push: ${formatChips(w)} RC stake returned.`));
    audio.chip();
  };

  const steps: Step[] = round ? [
    { title: 'Vos 7 cartes', body: round.player.map((c) => (c.joker ? 'Joker' : cardLabel(c))).join(' · ') },
    { title: 'Partage maison', body: `Haute (5) : ${round.playerSplit.high.map((c) => (c.joker ? 'Joker' : cardLabel(c))).join(' · ')} — ${round.playerSplit.highValue.name} | Basse (2) : ${round.playerSplit.low.map((c) => (c.joker ? 'Joker' : cardLabel(c))).join(' · ')}` },
    { title: 'Banque : 7 cartes', body: round.banker.map((c) => (c.joker ? 'Joker' : cardLabel(c))).join(' · ') },
    { title: 'Banque : partage et comparaison', body: `Banque haute : ${round.bankerSplit.highValue.name} · basse : ${round.bankerSplit.low.map((c) => (c.joker ? 'Joker' : cardLabel(c))).join(' · ')} → ${round.outcome === 'win' ? 'vous gagnez' : round.outcome === 'lose' ? 'la banque gagne' : 'égalité'}` },
  ] : [];

  return (
    <div className="p29-card" data-testid="paigow-game" data-soir={isGrandSoir() ? '1' : '0'}>
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Pai Gow poker · Phase 29', 'Pai Gow poker · Phase 29')}</p>
          <h3>{L(lang, 'Pai Gow : 7 cartes et un joker contre la banque', 'Pai Gow: 7 cards and a joker against the house')}</h3>
        </div>
        <div className="p19-actions p19-actions--tight"><HelpButton id="poker" /></div>
      </div>
      <p className="p19-text">{PAI_GOW_HOUSE_RULE_FR}</p>
      <div className="p19-actions">
        <label className="p29-field">
          {L(lang, `Mise (${PAI_GOW_LIMITS.min}–${PAI_GOW_LIMITS.max} RC)`, `Bet (${PAI_GOW_LIMITS.min}–${PAI_GOW_LIMITS.max} RC)`)}
          <input type="number" min={PAI_GOW_LIMITS.min} max={PAI_GOW_LIMITS.max} value={wager} onChange={(e) => setWager(Number(e.target.value))} />
        </label>
        <button type="button" className="btn btn--gold" onClick={play}>{L(lang, 'Distribuer · Pai Gow', 'Deal · Pai Gow')}</button>
        <span className="p19-sub">{L(lang, `Solde : ${formatChips(balance)} RC`, `Balance: ${formatChips(balance)} RC`)}</span>
      </div>
      {notice && <p className="p19-notice" role="status">{notice}</p>}
      {round && steps[step] && (
        <div className="p29-steps">
          <span className="p29-badge">{L(lang, `Croupier · étape ${step + 1}/${steps.length}`, `Dealer · step ${step + 1}/${steps.length}`)}</span>
          <strong>{steps[step]!.title}</strong>
          <p>{steps[step]!.body}</p>
          <div className="p29-cards">
            {(step === 0 ? round.player : step === 1 ? [...round.playerSplit.high, ...round.playerSplit.low] : step === 2 ? round.banker : [...round.bankerSplit.high, ...round.bankerSplit.low]).map((c, i) => (
              <span key={`${step}-${i}`} className="p19-card-slot">{c.joker ? <span className="p29-joker">JOKER</span> : <PlayingCard card={c} />}</span>
            ))}
          </div>
          <div className="p19-actions">
            <button type="button" className="table-btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>{L(lang, 'Précédent', 'Back')}</button>
            <button type="button" className="table-btn table-btn--primary" disabled={step >= steps.length - 1} onClick={() => { audio.click(); setStep((s) => s + 1); }}>{L(lang, 'Étape suivante', 'Next step')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Phase 29 — Baccarat Chemin de fer (banque tournante, sabot 416). */
export function CheminDeFerGame({ fromTable = false }: { fromTable?: boolean } = {}) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [wager, setWager] = useState<number>(CHEMIN_LIMITS.min);
  const [side, setSide] = useState<CheminSide>('ponte');
  const [shoe, setShoe] = useState<CheminShoe>(() => createCheminShoe(createRng(randomSeed())));
  const [coup, setCoup] = useState<CheminCoup | null>(null);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState('');

  const play = () => {
    audio.unlock();
    const w = clampWager(wager, CHEMIN_LIMITS, balance);
    if (!bankStake(w)) { setNotice(L(lang, 'Solde insuffisant.', 'Not enough balance.')); return; }
    const s = shouldReshuffleChemin(shoe) ? createCheminShoe(createRng(randomSeed())) : shoe;
    const c = playCheminCoup(s);
    setShoe(c.shoe);
    setCoup(c);
    setStep(0);
    const profit = c.netFor(side, w);
    bankCredit(w + profit, 'Chemin de fer · gain', 'bonus');
    useCareerStore.getState().recordChemin({ net: profit });
    if (fromTable) useCareerStore.getState().recordTable3d();
    setNotice(profit > 0
      ? L(lang, `Gagné : +${formatChips(Math.round(profit))} RC.`, `Won: +${formatChips(Math.round(profit))} RC.`)
      : profit < 0
        ? L(lang, `Perdu : -${formatChips(w)} RC.`, `Lost: -${formatChips(w)} RC.`)
        : L(lang, `Égalité : mise de ${formatChips(w)} RC rendue.`, `Push: ${formatChips(w)} RC stake returned.`));
    audio.chip();
  };

  const r = coup?.round;
  const steps: Step[] = r ? [
    { title: 'Le Ponte reçoit 2 cartes', body: `${r.player.map(cardLabel).join(' · ')} → ${r.playerTotal}`, cards: r.player.slice(0, 2) },
    { title: 'La Banque reçoit 2 cartes', body: `${r.banker.map(cardLabel).join(' · ')} → ${r.bankerTotal}`, cards: r.banker.slice(0, 2) },
    { title: 'Troisième carte (table de tirage)', body: `Ponte : ${r.player.length === 3 ? cardLabel(r.player[2]!) + ` → ${r.playerTotal}` : 'reste'} · Banque : ${r.banker.length === 3 ? cardLabel(r.banker[2]!) + ` → ${r.bankerTotal}` : 'reste'}`, cards: [...r.player.slice(2), ...r.banker.slice(2)] },
    { title: 'Résultat', body: `${r.outcome === 'player' ? 'Le Ponte gagne' : r.outcome === 'banker' ? 'La Banque gagne' : 'Égalité'} — Ponte ${r.playerTotal} · Banque ${r.bankerTotal}. Banque tenue par ${coup!.bankerName}, prochaine banque : ${['Vous', 'Comtesse Vera', 'Marco « Lux »', 'Dorian Bluff'][coup!.nextBankerSeat]}.`, cards: [...r.player, ...r.banker] },
  ].map((s) => ({ ...s, body: s.body })) as Step[] : [];

  return (
    <div className="p29-card" data-testid="chemin-game">
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Baccarat Chemin de fer · Phase 29', 'Baccarat Chemin de fer · Phase 29')}</p>
          <h3>{L(lang, 'Chemin de fer : la banque tourne, sabot de 416 cartes', 'Chemin de fer: rotating bank, 416-card shoe')}</h3>
        </div>
        <div className="p19-actions p19-actions--tight"><HelpButton id="baccara" /></div>
      </div>
      <p className="p19-text">{CHEMIN_RULES_FR}</p>
      <p className="p19-sub">{L(lang, `Sabot : ${shoe.cards.length} cartes · coups joués : ${shoe.coups} · banque actuelle : ${['Vous', 'Comtesse Vera', 'Marco « Lux »', 'Dorian Bluff'][shoe.bankerSeat]}`, `Shoe: ${shoe.cards.length} cards · coups played: ${shoe.coups} · current bank: ${['Vous', 'Comtesse Vera', 'Marco « Lux »', 'Dorian Bluff'][shoe.bankerSeat]}`)}</p>
      <div className="p19-actions">
        <label className="p29-field">
          {L(lang, `Mise (${CHEMIN_LIMITS.min}–${CHEMIN_LIMITS.max} RC)`, `Bet (${CHEMIN_LIMITS.min}–${CHEMIN_LIMITS.max} RC)`)}
          <input type="number" min={CHEMIN_LIMITS.min} max={CHEMIN_LIMITS.max} value={wager} onChange={(e) => setWager(Number(e.target.value))} />
        </label>
        <button type="button" className={`table-btn${side === 'banque' ? ' table-btn--primary' : ''}`} onClick={() => setSide('banque')}>{L(lang, 'Banque (0,95:1)', 'Bank (0.95:1)')}</button>
        <button type="button" className={`table-btn${side === 'ponte' ? ' table-btn--primary' : ''}`} onClick={() => setSide('ponte')}>{L(lang, 'Ponte (1:1)', 'Player (1:1)')}</button>
        <button type="button" className="btn btn--gold" onClick={play}>{L(lang, 'Jouer le coup', 'Play coup')}</button>
        <span className="p19-sub">{L(lang, `Solde : ${formatChips(balance)} RC`, `Balance: ${formatChips(balance)} RC`)}</span>
      </div>
      {notice && <p className="p19-notice" role="status">{notice}</p>}
      {coup && r && steps[step] && (
        <div className="p29-steps">
          <span className="p29-badge">{L(lang, `Croupier · étape ${step + 1}/${steps.length}`, `Dealer · step ${step + 1}/${steps.length}`)}</span>
          <strong>{steps[step]!.title}</strong>
          <p>{steps[step]!.body}</p>
          <div className="p29-cards">
            {(steps[step]!.cards ?? []).map((c, i) => <span key={`${step}-${i}`} className="p19-card-slot"><PlayingCard card={c} /></span>)}
          </div>
          <div className="p19-actions">
            <button type="button" className="table-btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>{L(lang, 'Précédent', 'Back')}</button>
            <button type="button" className="table-btn table-btn--primary" disabled={step >= steps.length - 1} onClick={() => { audio.click(); setStep((s) => s + 1); }}>{L(lang, 'Étape suivante', 'Next step')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function P29TablesGame() {
  return (
    <div className="p29-pair">
      <RoueSoirGame />
      <div className="p29-pair">
        <PaiGowGame />
        <CheminDeFerGame />
      </div>
    </div>
  );
}

/** Phase 30 — jeu ouvert depuis une table 3D (Pai Gow ou Chemin de fer). */
export function P29TableOverlay({ game, onClose }: { game: 'paigow' | 'chemin'; onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  return (
    <div className="p29-table-overlay" role="dialog" aria-label={game === 'paigow' ? 'Table de Pai Gow' : 'Table de Chemin de fer'} data-testid="p29-table-overlay">
      <div className="p29-table-modal">
        <div className="p19-actions p19-actions--tight">
          <span className="p29-badge">{game === 'paigow' ? 'Table 3D · Pai Gow · Le Lagon' : 'Table 3D · Chemin de fer · VIP'}</span>
          <button type="button" className="table-btn table-btn--small" onClick={onClose}>{L(lang, 'Fermer la table', 'Close table')}</button>
        </div>
        {game === 'paigow' ? <PaiGowGame fromTable /> : <CheminDeFerGame fromTable />}
      </div>
    </div>
  );
}
