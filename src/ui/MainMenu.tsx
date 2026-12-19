import { useEffect, useState } from 'react';
import { GAME_INFO } from '../config/settings';
import { formatChips, useWallet } from '../economy/walletStore';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { isCoarsePointer } from '../game/input/InputManager';
import AudioPanel from './AudioPanel';
import BonusHub from './bonus/BonusHub';
import MetaHub from './meta/MetaHub';
import SocialHub from './social/SocialHub';
import { useMeta } from '../games/meta/metaStore';
import ChallengesPanel from './arcade/ChallengesPanel';

interface MainMenuProps {
  ready: boolean;
}

export default function MainMenu({ ready }: MainMenuProps) {
  const progress = useGameStore((s) => s.loadingProgress);
  const label = useGameStore((s) => s.loadingLabel);
  const balance = useWallet((s) => s.balance);
  const [showChallenges, setShowChallenges] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showBonus, setShowBonus] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [showSocial, setShowSocial] = useState(false);
  const showcase = useMeta((s) => s.showcase);
  const syncMeta = useMeta((s) => s.syncProgress);
  const passTier = useMeta((s) => s.pass.xp);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.coin = showcase.coin || 'coin-gold';
    root.dataset.cardback = showcase.cardBack || 'back-classic';
    root.dataset.banner = showcase.banner || '';
  }, [showcase.coin, showcase.cardBack, showcase.banner]);
  useEffect(() => {
    const id = window.setTimeout(() => syncMeta(), 0);
    return () => window.clearTimeout(id);
  }, [syncMeta]);

  const play = () => {
    if (!ready) return;
    useGameStore.getState().enterGame();
    if (!isCoarsePointer()) getCurrentGame()?.requestPointerLock();
  };

  return (
    <div className="menu">
      <div className="menu__vignette" />
      <header className="menu__top">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            ♛
          </span>
          <span className="brand__name">{GAME_INFO.title}</span>
        </div>
        <div className="wallet-pill" title="Solde virtuel">
          <span className="wallet-pill__chip" aria-hidden="true" />
          <span className="wallet-pill__value">{formatChips(balance)}</span>
          <span className="wallet-pill__unit">{GAME_INFO.currency}</span>
        </div>
      </header>

      <div className="menu__led" aria-hidden="true">
        <div className="menu__led-track">
          <span>♛ ROYALE CASINO · JACKPOTS VIRTUELS EN DIRECT · 10 SALLES À EXPLORER · MONNAIE 100 % VIRTUELLE · ROYAL CHIPS OFFERTS · BONNE CHANCE ·</span>
          <span>♛ ROYALE CASINO · JACKPOTS VIRTUELS EN DIRECT · 10 SALLES À EXPLORER · MONNAIE 100 % VIRTUELLE · ROYAL CHIPS OFFERTS · BONNE CHANCE ·</span>
        </div>
      </div>

      <main className="menu__center">
        <p className="menu__eyebrow">Las Vegas · 10 salles à explorer</p>
        <h1 className="menu__title">
          <span>Royale</span>
          <span className="menu__title-gold">Casino</span>
        </h1>
        <div className="menu__rule" aria-hidden="true">
          <span />
          <i>♦</i>
          <span />
        </div>
        <p className="menu__tagline">{GAME_INFO.tagline}</p>

        <div className="menu__actions">
          <button type="button" className="btn btn--gold btn--large" onClick={play} disabled={!ready}>
            {ready ? 'Jouer' : 'Chargement…'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => useGameStore.getState().openPanel('map')}
            disabled={!ready}
          >
            Plan du casino
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setShowChallenges(true)}>
            Défis du jour
          </button>
          <div className="menu__hub" role="group" aria-label="Progression">
            {([
              ['profile', '👤 Profil'],
              ['wallet', '💰 Portefeuille'],
              ['missions', '📜 Missions'],
              ['leaderboard', '🏆 Classements'],
              ['achievements', '🎖️ Succès'],
              ['shop', '🛍️ Boutique'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className="btn btn--ghost menu__hub-btn" onClick={() => useGameStore.getState().openPanel(id)}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn--gold menu__bonus-btn" onClick={() => setShowBonus(true)}>
            🎁 Activités bonus
          </button>
          <button type="button" className="btn btn--ghost menu__meta-btn" onClick={() => setShowMeta(true)}>
            🎫 Pass & Événements {Math.floor(passTier / 150) > 0 ? `· palier ${Math.floor(passTier / 150)}` : ''}
          </button>
          <button type="button" className="btn btn--ghost menu__social-btn" onClick={() => setShowSocial(true)}>
            👥 Social
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => setShowAudio(true)}>
            🔊 Son
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => useGameStore.getState().openPanel('credits')}
          >
            Crédits
          </button>
        </div>

        {!ready && (
          <div className="menu__loading" role="status" aria-live="polite">
            <div className="menu__loading-bar">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p>
              {label} · {Math.round(progress * 100)} %
            </p>
          </div>
        )}
      </main>

      {showBonus && <BonusHub onClose={() => setShowBonus(false)} onOpenMeta={() => { setShowBonus(false); setShowMeta(true); }} />}

      {showMeta && <MetaHub onClose={() => setShowMeta(false)} />}

      {showSocial && <SocialHub onClose={() => setShowSocial(false)} />}

      {showAudio && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="menu-audio-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">Royale Casino · Audio</p>
            <h2 id="menu-audio-title" className="modal__title">
              Son et musiques
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <AudioPanel />
            <div className="modal__actions">
              <button type="button" className="btn btn--gold" onClick={() => setShowAudio(false)}>
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {showChallenges && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="menu-challenge-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">Royale Casino · Défis quotidiens</p>
            <h2 id="menu-challenge-title" className="modal__title">
              Défi du jour
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <ChallengesPanel />
            <div className="modal__actions">
              <button type="button" className="btn btn--gold" onClick={() => setShowChallenges(false)}>
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="menu__footer">
        <p>
          <strong>Monnaie virtuelle uniquement.</strong> Les Royal Chips sont offerts et n’ont aucune valeur réelle.
        </p>
        <p className="menu__footer-keys">PC : ZQSD / WASD · Souris · E · Échap — Mobile : joystick tactile</p>
      </footer>
    </div>
  );
}
