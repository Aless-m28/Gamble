import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankBalance, bankSpend, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed } from '../../slots/rng';
import {
  AUCTION_AI_BIDDERS,
  AUCTION_AI_DELAY,
  AUCTION_SALE_LOTS,
  AUCTION_SOFT_CLOSE_SECONDS,
  AUCTION_TIMER_SECONDS,
  aiExhausted,
  aiTurn,
  createAuction,
  playerBid,
  playerPass,
  temperamentLabel,
  tickAuction,
  type AuctionState,
} from '../../games/auction/auction';
import { AUCTION_LOTS, type AuctionLotDef } from '../../games/auction/lots';
import { auctionCollectionCount, unownedLots, useAuctionStore } from '../../games/auction/auctionStore';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useChallengesStore } from '../../games/challengeStore';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import SpecialHud, { useSpecialView, useTablePoint } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';

const CATEGORY_LABEL: Record<AuctionLotDef['category'], { fr: string; en: string }> = {
  decor: { fr: 'Décoration rare', en: 'Rare decoration' },
  machine: { fr: 'Machine à thème', en: 'Themed machine' },
  tableau: { fr: 'Tableau de la salle', en: 'Room painting' },
};

/**
 * Phase 35 — La Vente aux enchères (overlay de la 18e salle « Les Enchères »).
 * Phase 40 — vue 3D jouable par défaut sur l'estrade (HUD transparent, tags sur
 * la scène, chrono et journal animés), fenêtre 2D conservée en option.
 */
export default function AuctionOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [viewMode, toggleView] = useSpecialView();
  const { pt, cameraView } = useTablePoint('auction');
  const owned = useAuctionStore((s) => s.ownedLotIds);
  const [saleLots, setSaleLots] = useState<AuctionLotDef[] | null>(null);
  const [lotIndex, setLotIndex] = useState(0);
  const [auction, setAuction] = useState<AuctionState | null>(null);
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState<{ won: number; spent: number; lots: number } | null>(null);
  const rngRef = useRef(createRng(randomSeed()));
  const settledRef = useRef(false);
  const saleStatsRef = useRef({ won: 0, spent: 0 });
  const ownedRef = useRef(owned);
  ownedRef.current = owned;

  const bidding = auction?.phase === 'bidding';

  // Chronomètre (100 ms) et décisions des IA.
  useEffect(() => {
    if (!bidding) return;
    const id = window.setInterval(() => {
      setAuction((prev) => {
        if (!prev || prev.phase !== 'bidding') return prev;
        let next = tickAuction(prev, 0.1);
        if (next.phase === 'bidding' && next.aiClock >= AUCTION_AI_DELAY) {
          next = { ...aiTurn(next, rngRef.current), aiClock: 0 };
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [bidding]);

  // Règlement d'un lot dès que la vente est terminée.
  useEffect(() => {
    if (!auction || auction.phase !== 'sold' || settledRef.current) return;
    settledRef.current = true;
    const a = auction;
    const lot = a.lot;
    const wonByPlayer = a.winner === 'player';
    if (wonByPlayer) {
      const price = a.soldPrice;
      if (bankSpend(price, `Enchères · ${lot.nameFr}`, 'purchase')) {
        useAuctionStore.getState().ownLot(lot, price);
        saleStatsRef.current.won += 1;
        saleStatsRef.current.spent += price;
        useChallengesStore.getState().record('auction-win', 1);
        audio.winSmall();
        setNotice(
          L(lang,
            `🔨 Adjugé ! « ${lot.nameFr} » est à vous pour ${formatChips(price)} RC.`,
            `🔨 Sold! “${lot.nameEn}” is yours for ${formatChips(price)} RC.`),
        );
      } else {
        setNotice(L(lang, 'Solde insuffisant pour régler ce lot.', 'Not enough balance to pay for this lot.'));
      }
    } else if (a.winner === null) {
      useAuctionStore.getState().recordSale(lot.id, 0, false);
      audio.chip();
      setNotice(L(lang, `Lot « ${lot.nameFr} » invendu : personne n’a enchéri.`, `Lot “${lot.nameEn}” unsold: nobody bid.`));
    } else {
      useAuctionStore.getState().recordSale(lot.id, a.soldPrice, false);
      audio.lose();
      setNotice(
        L(lang,
          `« ${lot.nameFr} » adjugé à ${a.highestName} pour ${formatChips(a.soldPrice)} RC.`,
          `“${lot.nameEn}” sold to ${a.highestName} for ${formatChips(a.soldPrice)} RC.`),
      );
    }
    if (a.playerBids > 0) useChallengesStore.getState().record('auction-bid', a.playerBids);
    useCareerStore.getState().recordAuction({
      bids: a.playerBids,
      won: wonByPlayer,
      price: wonByPlayer ? a.soldPrice : 0,
      exclusive: wonByPlayer && lot.exclusive,
      completed: false,
    });
    useProfile.getState().refreshAchievements();
  }, [auction, lang]);

  const startLot = (lot: AuctionLotDef, idx: number, count: number) => {
    const budget = Math.floor(bankBalance());
    if (budget < lot.startBid && budget <= 0) {
      setNotice(L(lang, 'Solde épuisé : impossible de participer à cette vente.', 'Balance empty: cannot take part in this sale.'));
    }
    settledRef.current = false;
    setLotIndex(idx);
    setNotice('');
    setAuction(createAuction(lot, idx, count, { playerBudget: Math.max(0, budget), bidders: AUCTION_AI_BIDDERS, budgetScale: 1 }));
    rngRef.current = createRng(randomSeed());
    audio.chip();
  };

  const startSale = () => {
    audio.unlock();
    const remaining = unownedLots(owned);
    if (remaining.length === 0) {
      setNotice(L(lang, 'Collection complète : vous possédez déjà les 18 lots uniques !', 'Complete collection: you already own all 18 unique lots!'));
      return;
    }
    const lots = remaining.slice(0, AUCTION_SALE_LOTS);
    saleStatsRef.current = { won: 0, spent: 0 };
    setSummary(null);
    setSaleLots(lots);
    startLot(lots[0]!, 0, lots.length);
  };

  const nextLot = () => {
    if (!saleLots) return;
    if (lotIndex + 1 < saleLots.length) {
      startLot(saleLots[lotIndex + 1]!, lotIndex + 1, saleLots.length);
    } else {
      useCareerStore.getState().recordAuction({ bids: 0, won: false, price: 0, exclusive: false, completed: true });
      useProfile.getState().refreshAchievements();
      setSummary({ won: saleStatsRef.current.won, spent: saleStatsRef.current.spent, lots: saleLots.length });
      setAuction(null);
      setSaleLots(null);
    }
  };

  const bid = () => {
    if (!auction || auction.phase !== 'bidding') return;
    const res = playerBid(auction, Math.floor(bankBalance()));
    if (!res.ok) {
      setNotice(res.error === 'Solde insuffisant pour cette enchère.' ? L(lang, 'Solde insuffisant pour cette enchère.', 'Not enough balance for this bid.') : res.error ?? '');
      return;
    }
    setNotice('');
    setAuction(res.state);
    audio.chip();
  };

  const pass = () => {
    if (!auction || auction.phase !== 'bidding') return;
    setAuction(playerPass(auction));
    audio.chip();
  };

  const lot = auction?.lot ?? null;
  const canBid = !!auction && auction.phase === 'bidding' && !auction.playerPassed && auction.highest !== 'player' && auction.nextBid <= Math.floor(balance);
  const timeRatio = auction ? Math.max(0, Math.min(1, auction.timeLeft / AUCTION_TIMER_SECONDS)) : 0;
  const collection = useMemo(() => auctionCollectionCount(owned), [owned]);

  // Raccourcis clavier : Échap = quitter, Espace = ouvrir / enchérir / lot suivant, P = passer.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // Phase 40 : l'aide rapide ouverte garde la main (Échap la referme sans quitter la table).
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      onClose();
      return;
    }
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    if (el && typeof el.closest === 'function' && el.closest('button') && (k === ' ' || k === 'enter')) return;
    if (k === ' ' || k === 'enter') {
      e.preventDefault();
      audio.unlock();
      if (auction?.phase === 'bidding') {
        if (canBid) bid();
      } else if (auction?.phase === 'sold') nextLot();
      else if (!auction && !summary) startSale();
      return;
    }
    if (viewMode === '3d' && (k === 'p') && auction?.phase === 'bidding' && !auction.playerPassed) {
      e.preventDefault();
      pass();
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  const meta = (
    <>
      <span className="p34-pill">🏷️ {L(lang, 'Collection', 'Collection')} : {collection}/{AUCTION_LOTS.length} {L(lang, 'lots', 'lots')}</span>
      <span className="p34-pill">⏱️ {L(lang, `Chrono ${AUCTION_TIMER_SECONDS} s · clôture douce ${AUCTION_SOFT_CLOSE_SECONDS} s`, `${AUCTION_TIMER_SECONDS} s timer · ${AUCTION_SOFT_CLOSE_SECONDS} s soft close`)}</span>
      <span className="p34-pill">🤖 {L(lang, '3 IA : prudente, agressive, bluffeuse', '3 AIs: cautious, aggressive, bluffer')}</span>
    </>
  );

  const lotBody = lot && auction && (
    <>
      <div className="p35-lot-top">
        <span className="p35-lot-index">
          {L(lang, `Lot ${auction.lotIndex + 1}/${auction.lotCount}`, `Lot ${auction.lotIndex + 1}/${auction.lotCount}`)}
        </span>
        <span className="p35-lot-cat">{L(lang, CATEGORY_LABEL[lot.category].fr, CATEGORY_LABEL[lot.category].en)}</span>
        {lot.exclusive && <span className="p35-lot-exclusive">💎 {L(lang, 'Lot exclusif', 'Exclusive lot')}</span>}
      </div>
      <div className="p35-lot-main">
        <span className="p35-lot-emoji" aria-hidden="true">{lot.emoji}</span>
        <div>
          <h3 className="p35-lot-name">{L(lang, lot.nameFr, lot.nameEn)}</h3>
          <p className="p35-lot-desc">{L(lang, lot.descFr, lot.descEn)}</p>
          <p className="p35-lot-prices">
            {L(lang, 'Mise à prix', 'Starting bid')} : <strong>{formatChips(lot.startBid)} RC</strong>
            {' · '}{L(lang, 'Valeur estimée', 'Estimated value')} : {formatChips(lot.value)} RC
            {' · '}{L(lang, 'Pas', 'Increment')} : {formatChips(auction.nextBid > 0 ? auction.nextBid - Math.max(0, auction.log[0]?.amount ?? 0) : 50)} RC
          </p>
        </div>
      </div>

      <div className="p35-timer" aria-label={L(lang, 'Temps restant', 'Time left')}>
        <div className="p35-timer-bar" aria-hidden="true">
          <i style={{ width: `${timeRatio * 100}%` }} className={auction.timeLeft <= AUCTION_SOFT_CLOSE_SECONDS ? 'is-hot' : ''} />
        </div>
        <div className="p35-timer-row">
          <span>⏱️ <strong>{auction.timeLeft.toFixed(1)} s</strong></span>
          <span>
            {auction.highest
              ? <>{L(lang, 'Plus offrant', 'Highest bidder')} : <strong>{auction.highestName}</strong> ({formatChips(Math.max(0, auction.log[0]?.amount ?? 0))} RC)</>
              : L(lang, 'Aucune enchère pour l’instant', 'No bids yet')}
          </span>
          <span>{L(lang, 'Prochaine enchère', 'Next bid')} : <strong>{formatChips(auction.nextBid)} RC</strong></span>
        </div>
      </div>

      {viewMode === '3d' && auction.phase !== 'bidding' && (
        <div className="p35-sold" data-testid="auction-sold">
          <strong>
            {auction.winner === null
              ? L(lang, 'Lot invendu', 'Unsold')
              : auction.winner === 'player'
                ? L(lang, `🔨 Adjugé ! Vous remportez « ${lot.nameFr} » pour ${formatChips(auction.soldPrice)} RC.`, `🔨 Sold! You win “${lot.nameEn}” for ${formatChips(auction.soldPrice)} RC.`)
                : L(lang, `🔨 Adjugé à ${auction.highestName} pour ${formatChips(auction.soldPrice)} RC.`, `🔨 Sold to ${auction.highestName} for ${formatChips(auction.soldPrice)} RC.`)}
          </strong>
          {auction.winner === 'player' && lot.exclusive && (
            <span className="p35-lot-exclusive">💎 {L(lang, 'Décoration exclusive débloquée dans la boutique !', 'Exclusive decoration unlocked in the shop!')}</span>
          )}
        </div>
      )}
    </>
  );

  const sideBody = lot && auction && (
    <>
      <div className="p35-bidders">
        <h4>{L(lang, 'Enchérisseurs IA', 'AI bidders')}</h4>
        {auction.bidders.map((b) => {
          const t = temperamentLabel(b.def.temperament);
          const isHigh = auction.highest === b.def.id;
          return (
            <div key={b.def.id} className={`p35-bidder${isHigh ? ' is-high' : ''}${b.passed ? ' is-passed' : ''}`}>
              <span className="p35-bidder-emoji" aria-hidden="true">{b.def.emoji}</span>
              <div>
                <strong>{L(lang, b.def.nameFr, b.def.nameEn)}</strong>
                <small>
                  {L(lang, t.fr, t.en)} · {L(lang, 'budget', 'budget')} {formatChips(b.budget)} RC
                  {b.lastBid !== null ? ` · ${L(lang, 'dernière enchère', 'last bid')} ${formatChips(b.lastBid)} RC` : ''}
                  {b.passed ? ` · ${L(lang, 'a passé', 'passed')}` : isHigh ? ` · ${L(lang, 'plus offrant', 'highest')}` : ''}
                </small>
              </div>
            </div>
          );
        })}
      </div>
      <div className="p35-log">
        <h4>{L(lang, 'Journal des enchères', 'Bid log')}</h4>
        {auction.log.length === 0 && <p className="p35-log-empty">{L(lang, 'Aucune enchère.', 'No bids.')}</p>}
        {auction.log.slice(0, 8).map((e) => (
          <p key={e.id} className={`${e.who === 'player' ? 'is-player' : ''}${viewMode === '3d' ? ' t40-log-in' : ''}`}>
            <span>#{e.id}</span> {e.name} — <strong>{formatChips(e.amount)} RC</strong>
          </p>
        ))}
      </div>
    </>
  );

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    const podium = pt(0, -4.4, 1.35);
    const stageFront = pt(0, -3.1, 1.1);
    const soldNow = auction?.phase === 'sold';
    return (
      <SpecialHud
        id="auction"
        camKind="auction"
        testId="auction-overlay"
        title={L(lang, 'La Vente aux enchères', 'The Auction Sale')}
        titleEn={L(lang, 'La Vente aux enchères', 'The Auction Sale')}
        icon="🔨"
        eyebrow={L(lang, 'LES ENCHÈRES · SALLE DE VENTE · VUE 3D', 'LES ENCHÈRES · AUCTION ROOM · 3D VIEW')}
        meta={meta}
        onClose={onClose}
        onToggle2D={toggleView}
        dock={(
          <>
            {notice && <p className="t3d__notice" role="status">{notice}</p>}
            {lot && auction && auction.phase === 'bidding' ? (
              <div className="t3d__actions t3d__actions--center">
                <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={bid} disabled={!canBid} data-testid="auction-bid">
                  🙋 {L(lang, `Enchérir à ${formatChips(auction.nextBid)} RC`, `Bid ${formatChips(auction.nextBid)} RC`)} <kbd className="t3d__kbd">Espace</kbd>
                </button>
                <button type="button" className="p34-btn" onClick={pass} disabled={auction.playerPassed} data-testid="auction-pass">
                  {auction.playerPassed ? L(lang, 'Vous avez passé', 'You passed') : L(lang, 'Passer ce lot', 'Pass this lot')} <kbd className="t3d__kbd">P</kbd>
                </button>
                {auction.highest === 'player' && (
                  <span className="p34-pill p34-pill--gold">✅ {L(lang, 'Vous êtes le plus offrant', 'You are the highest bidder')}</span>
                )}
                {auction.playerPassed && !aiExhausted(auction) && (
                  <span className="p34-pill">{L(lang, 'Les IA se disputent encore le lot…', 'The AIs are still bidding…')}</span>
                )}
              </div>
            ) : soldNow ? (
              <div className="t3d__actions t3d__actions--center">
                <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={nextLot} data-testid="auction-next">
                  {lotIndex + 1 < (saleLots?.length ?? 0) ? L(lang, 'Lot suivant →', 'Next lot →') : L(lang, 'Voir le bilan de la vente', 'See sale summary')} <kbd className="t3d__kbd">Espace</kbd>
                </button>
              </div>
            ) : null}
          </>
        )}
      >
        <div className="t40-auction" data-p40-view={cameraView}>
          <div className="t40-tag t40-tag--stage" style={{ left: `${podium.x * 100}%`, top: `${podium.y * 100}%` }}>
            <span className="t3d__tag-title">🔨 {L(lang, 'Commissaire-priseur', 'Auctioneer')}</span>
            <span className="t3d__tag-sub">{bidding ? L(lang, 'Enchères ouvertes', 'Bidding open') : L(lang, 'Prêt pour la vente', 'Ready to sell')}</span>
          </div>
          {soldNow && (
            <div key={`sold-${auction.lotIndex}`} className="t40-hammer" style={{ left: `${stageFront.x * 100}%`, top: `${stageFront.y * 100}%` }} aria-hidden="true">
              🔨 {L(lang, 'ADJUGÉ !', 'SOLD!')}
            </div>
          )}

          {!auction && !summary && (
            <div className="t40-panel t40-auction__start">
              <p className="p34-sub">
                {L(lang,
                  '18 lots uniques : 6 décorations exclusives, 6 machines à thème et 6 tableaux de la salle. Cinq lots par vente, chrono de 20 s, trois enchérisseurs IA. Tout en Royal Chips virtuels.',
                  '18 unique lots: 6 exclusive decorations, 6 themed machines and 6 room paintings. Five lots per sale, 20 s timer, three AI bidders. All in virtual Royal Chips.')}
              </p>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={startSale} data-testid="auction-start">
                {L(lang, '🔨 Ouvrir une vente (5 lots)', '🔨 Open a sale (5 lots)')} <kbd className="t3d__kbd">Espace</kbd>
              </button>
              <p className="p34-hint">
                {L(lang, 'Mise à prix en RC · le plus offrant à la fin du chrono remporte le lot.', 'Starting price in RC · highest bidder at the end of the timer wins the lot.')}
              </p>
            </div>
          )}

          {summary && (
            <div className="t40-panel t40-auction__start" data-testid="auction-summary">
              <h3>{L(lang, 'Vente terminée', 'Sale finished')}</h3>
              <p>
                {L(lang,
                  `Lots remportés : ${summary.won}/${summary.lots} · dépensé : ${formatChips(summary.spent)} RC · collection : ${collection}/${AUCTION_LOTS.length}.`,
                  `Lots won: ${summary.won}/${summary.lots} · spent: ${formatChips(summary.spent)} RC · collection: ${collection}/${AUCTION_LOTS.length}.`)}
              </p>
              <button type="button" className="p34-btn p34-btn--gold" onClick={startSale} data-testid="auction-new-sale">
                {L(lang, 'Ouvrir une nouvelle vente', 'Open a new sale')}
              </button>
            </div>
          )}

          {lot && auction && (
            <div className="t40-auction__grid">
              <section className="t40-panel t40-panel--lot">{lotBody}</section>
              <aside className="t40-panel t40-panel--side">{sideBody}</aside>
            </div>
          )}
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay p35-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'La Vente aux enchères', 'The Auction Sale')} data-testid="auction-overlay">
      <div className="p34-card p35-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'LES ENCHÈRES · SALLE DE VENTE · PHASE 35', 'LES ENCHÈRES · AUCTION ROOM · PHASE 35')}</p>
            <h2 className="p34-title">🔨 {L(lang, 'La Vente aux enchères', 'The Auction Sale')}</h2>
          </div>
          <Table2DQuickActions id="auction" onToggleView={toggleView} onClose={onClose} closeTestId="auction-close" />
        </header>

        <p className="p34-sub">
          {L(lang,
            '18 lots uniques : 6 décorations exclusives introuvables en boutique, 6 machines à thème et 6 tableaux de la salle. Cinq lots par vente, chrono de 20 s (clôture douce à 8 s), trois enchérisseurs IA avec budget et tempérament. Tout en Royal Chips virtuels : aucun argent réel, aucun achat.',
            '18 unique lots: 6 exclusive decorations unavailable in the shop, 6 themed machines and 6 room paintings. Five lots per sale, 20 s timer (soft close at 8 s), three AI bidders with budget and temperament. All in virtual Royal Chips: no real money, no purchases.')}
        </p>

        <div className="p34-quiz-meta">{meta}</div>

        {notice && <p className="p34-notice" role="status">{notice}</p>}

        {!auction && !summary && (
          <div className="p34-start">
            <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={startSale} data-testid="auction-start">
              {L(lang, '🔨 Ouvrir une vente (5 lots)', '🔨 Open a sale (5 lots)')}
            </button>
            <p className="p34-hint">
              {L(lang, 'Mise à prix en RC · le plus offrant à la fin du chrono remporte le lot.', 'Starting price in RC · highest bidder at the end of the timer wins the lot.')}
            </p>
          </div>
        )}

        {summary && (
          <div className="p34-result" data-testid="auction-summary">
            <h3>{L(lang, 'Vente terminée', 'Sale finished')}</h3>
            <p>
              {L(lang,
                `Lots remportés : ${summary.won}/${summary.lots} · dépensé : ${formatChips(summary.spent)} RC · collection : ${collection}/${AUCTION_LOTS.length}.`,
                `Lots won: ${summary.won}/${summary.lots} · spent: ${formatChips(summary.spent)} RC · collection: ${collection}/${AUCTION_LOTS.length}.`)}
            </p>
            <button type="button" className="p34-btn p34-btn--gold" onClick={startSale} data-testid="auction-new-sale">
              {L(lang, 'Ouvrir une nouvelle vente', 'Open a new sale')}
            </button>
          </div>
        )}

        {lot && auction && (
          <div className="p35-sale">
            <div className="p35-lot">
              {lotBody}
              {auction.phase === 'bidding' ? (
                <div className="p35-actions">
                  <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={bid} disabled={!canBid} data-testid="auction-bid">
                    🙋 {L(lang, `Enchérir à ${formatChips(auction.nextBid)} RC`, `Bid ${formatChips(auction.nextBid)} RC`)}
                  </button>
                  <button type="button" className="p34-btn" onClick={pass} disabled={auction.playerPassed} data-testid="auction-pass">
                    {auction.playerPassed ? L(lang, 'Vous avez passé', 'You passed') : L(lang, 'Passer ce lot', 'Pass this lot')}
                  </button>
                  {auction.highest === 'player' && (
                    <span className="p34-pill p34-pill--gold">✅ {L(lang, 'Vous êtes le plus offrant', 'You are the highest bidder')}</span>
                  )}
                  {auction.playerPassed && !aiExhausted(auction) && (
                    <span className="p34-pill">{L(lang, 'Les IA se disputent encore le lot…', 'The AIs are still bidding…')}</span>
                  )}
                </div>
              ) : (
                <div className="p35-sold" data-testid="auction-sold">
                  <strong>
                    {auction.winner === null
                      ? L(lang, 'Lot invendu', 'Unsold')
                      : auction.winner === 'player'
                        ? L(lang, `🔨 Adjugé ! Vous remportez « ${lot.nameFr} » pour ${formatChips(auction.soldPrice)} RC.`, `🔨 Sold! You win “${lot.nameEn}” for ${formatChips(auction.soldPrice)} RC.`)
                        : L(lang, `🔨 Adjugé à ${auction.highestName} pour ${formatChips(auction.soldPrice)} RC.`, `🔨 Sold to ${auction.highestName} for ${formatChips(auction.soldPrice)} RC.`)}
                  </strong>
                  {auction.winner === 'player' && lot.exclusive && (
                    <span className="p35-lot-exclusive">💎 {L(lang, 'Décoration exclusive débloquée dans la boutique !', 'Exclusive decoration unlocked in the shop!')}</span>
                  )}
                  <button type="button" className="p34-btn p34-btn--gold" onClick={nextLot} data-testid="auction-next">
                    {lotIndex + 1 < (saleLots?.length ?? 0) ? L(lang, 'Lot suivant →', 'Next lot →') : L(lang, 'Voir le bilan de la vente', 'See sale summary')}
                  </button>
                </div>
              )}
            </div>

            <aside className="p35-side">{sideBody}</aside>
          </div>
        )}
      </div>
    </div>
  );
}
