import { useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { ACHIEVEMENTS, GAME_LABELS, titleLabel } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import {
  LOYALTY_MAX_LEVEL,
  LOYALTY_SHOP,
  LOYALTY_TIERS,
  canClaimDailyPrime,
  dailyPrimeForLevel,
  formatPlayTime,
  levelProgressFromWagered,
  loyaltyAvailable,
  loyaltyPointsEarned,
  nextTier,
  tierForWagered,
  wageredForLevel,
} from '../../games/phase19/loyalty';
import { useLoyaltyStore } from '../../games/phase19/loyaltyStore';
import { eventRewardMultiplier } from '../../games/phase19/casinoLife';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

function gameName(lang: Lang, key: string): string {
  return L(lang, GAME_LABELS[key] ?? key, key);
}

export default function LoyaltyPanel() {
  const lang = usePolish((s) => s.lang);
  const profile = useProfile((s) => s.profile);
  const spent = useLoyaltyStore((s) => s.spent);
  const owned = useLoyaltyStore((s) => s.owned);
  const lastPrimeDay = useLoyaltyStore((s) => s.lastPrimeDay);
  const secondsPlayed = useLoyaltyStore((s) => s.secondsPlayed);
  const wageredStore = useLoyaltyStore((s) => s.wagered);
  const [notice, setNotice] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const wagered = Math.max(profile.stats.staked, wageredStore);
  const level = levelProgressFromWagered(wagered);
  const tier = tierForWagered(wagered);
  const next = nextTier(wagered);
  const points = loyaltyAvailable(wagered, spent);
  const earned = loyaltyPointsEarned(wagered);
  const unlocked = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]);
  const primeReady = canClaimDailyPrime(lastPrimeDay, now);
  const primeAmount = Math.round(dailyPrimeForLevel(level.level) * eventRewardMultiplier(now));

  const claimPrime = () => {
    audio.unlock();
    const res = useLoyaltyStore.getState().claimDailyPrime(level.level, wagered);
    if (res.ok) {
      audio.winSmall();
      setNotice(L(lang, `Prime quotidienne créditée : +${formatChips(res.amount ?? 0)} RC virtuels.`, `Daily bonus credited: +${formatChips(res.amount ?? 0)} virtual RC.`));
    } else {
      setNotice(L(lang, 'Prime déjà réclamée aujourd’hui.', 'Bonus already claimed today.'));
    }
  };

  const buy = (id: string) => {
    audio.unlock();
    const res = useLoyaltyStore.getState().buy(id, wagered);
    if (res.ok && res.item) {
      audio.chip();
      setNotice(
        res.item.grantChips
          ? L(lang, `Échangé : ${formatChips(res.item.grantChips)} RC virtuels de partie gratuite crédités.`, `Redeemed: ${formatChips(res.item.grantChips)} virtual RC free play credited.`)
          : L(lang, `Cosmétique obtenu : ${L(lang, res.item.nameFr, res.item.nameEn)}.`, `Cosmetic unlocked: ${L(lang, res.item.nameFr, res.item.nameEn)}.`),
      );
    } else {
      audio.error();
      setNotice(L(lang, res.error === 'Jetons de fidélité insuffisants.' ? 'Jetons de fidélité insuffisants.' : 'Objet déjà obtenu.', res.error === 'Jetons de fidélité insuffisants.' ? 'Not enough loyalty tokens.' : 'Item already owned.'));
    }
  };

  const games = Object.entries(profile.stats.games).sort((a, b) => b[1].played - a[1].played);

  return (
    <div className="p19-loyalty">
      <section className="p19-loyalty__hero">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Progression du joueur · Royal Chips virtuels', 'Player progression · virtual Royal Chips')}</p>
          <h3>
            {L(lang, 'Niveau', 'Level')} {level.level} · {L(lang, tier.fr, tier.en)} <span aria-hidden="true">{tier.icon}</span>
          </h3>
          <div className="p19-progress" aria-label={L(lang, `Niveau ${level.level}`, `Level ${level.level}`)}>
            <span style={{ width: `${Math.round(level.ratio * 100)}%`, background: tier.color }} />
          </div>
          <p className="p19-sub">
            {level.level >= LOYALTY_MAX_LEVEL
              ? L(lang, 'Niveau maximal atteint.', 'Maximum level reached.')
              : L(lang, `${formatChips(level.into)} / ${formatChips(level.need)} RC joués vers le niveau ${level.level + 1} (${formatChips(wageredForLevel(level.level + 1))} RC au total)`, `${formatChips(level.into)} / ${formatChips(level.need)} RC wagered towards level ${level.level + 1} (${formatChips(wageredForLevel(level.level + 1))} RC total)`)}
          </p>
          <p className="p19-sub">
            {next
              ? L(lang, `Prochain palier : ${next.fr} à ${formatChips(next.minWagered)} RC joués.`, `Next tier: ${next.en} at ${formatChips(next.minWagered)} RC wagered.`)
              : L(lang, 'Palier le plus élevé atteint.', 'Highest tier reached.')}
            {' '}
            {L(lang, 'Titre actuel', 'Current title')} : {L(lang, titleLabel(profile.equipped.title), titleLabel(profile.equipped.title))}
          </p>
        </div>
        <div className="p19-loyalty__balance">
          <strong>{formatChips(points)}</strong>
          <span>{L(lang, 'jetons de fidélité disponibles', 'loyalty tokens available')}</span>
          <small>{L(lang, `${formatChips(earned)} gagnés (1 pour 100 RC joués) · ${formatChips(spent)} dépensés`, `${formatChips(earned)} earned (1 per 100 RC wagered) · ${formatChips(spent)} spent`)}</small>
        </div>
      </section>

      {notice && <p className="p19-notice" role="status">{notice}</p>}

      <section className="p19-section">
        <h4>{L(lang, 'Paliers et titres', 'Tiers and titles')}</h4>
        <div className="p19-tiers">
          {LOYALTY_TIERS.map((t) => (
            <div key={t.id} className={`p19-tier${t.id === tier.id ? ' is-current' : ''}`} style={{ borderColor: t.color }}>
              <span aria-hidden="true">{t.icon}</span>
              <strong>{L(lang, t.fr, t.en)}</strong>
              <small>{formatChips(t.minWagered)} RC</small>
            </div>
          ))}
        </div>
      </section>

      <section className="p19-section p19-prime">
        <div>
          <h4>{L(lang, 'Prime quotidienne de fidélité', 'Daily loyalty bonus')}</h4>
          <p className="p19-sub">
            {L(lang, `Prime du jour à votre niveau ${level.level} : ${formatChips(primeAmount)} RC virtuels (base ${formatChips(dailyPrimeForLevel(level.level))} RC, multiplicateur d’événement appliqué).`, `Today’s bonus at level ${level.level}: ${formatChips(primeAmount)} virtual RC (base ${formatChips(dailyPrimeForLevel(level.level))} RC, event multiplier applied).`)}
          </p>
        </div>
        <button type="button" className="btn btn--gold" disabled={!primeReady} onClick={claimPrime}>
          {primeReady ? L(lang, 'Réclamer la prime', 'Claim bonus') : L(lang, 'Prime déjà réclamée', 'Bonus already claimed')}
        </button>
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Boutique de fidélité', 'Loyalty shop')}</h4>
        <p className="p19-sub">{L(lang, 'Échangez vos jetons contre des cosmétiques ou des parties gratuites en Royal Chips virtuels. Aucun achat réel.', 'Redeem tokens for cosmetics or free play in virtual Royal Chips. No real purchase.')}</p>
        <div className="p19-shop">
          {LOYALTY_SHOP.map((item) => {
            const has = owned.includes(item.id);
            const can = points >= item.cost && !has;
            return (
              <div key={item.id} className={`p19-shop__item${has ? ' is-owned' : ''}`}>
                <span className="p19-shop__icon" aria-hidden="true">{item.icon}</span>
                <strong>{L(lang, item.nameFr, item.nameEn)}</strong>
                <p className="p19-sub">{L(lang, item.descFr, item.descEn)}</p>
                <button type="button" className="table-btn table-btn--small" disabled={!can} onClick={() => buy(item.id)}>
                  {has
                    ? L(lang, 'Obtenu', 'Owned')
                    : L(lang, `${item.cost} jetons`, `${item.cost} tokens`)}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Page de profil', 'Profile page')}</h4>
        <div className="p19-stat-grid">
          <div className="p19-stat"><small>{L(lang, 'Niveau', 'Level')}</small><strong>{level.level}</strong></div>
          <div className="p19-stat"><small>{L(lang, 'Royal Chips joués', 'Royal Chips wagered')}</small><strong>{formatChips(wagered)} RC</strong></div>
          <div className="p19-stat"><small>{L(lang, 'Plus gros gain', 'Biggest win')}</small><strong>{formatChips(profile.stats.bestWin)} RC</strong></div>
          <div className="p19-stat"><small>{L(lang, 'Temps passé', 'Time played')}</small><strong>{formatPlayTime(secondsPlayed)}</strong></div>
          <div className="p19-stat"><small>{L(lang, 'Parties jouées', 'Rounds played')}</small><strong>{formatChips(profile.stats.played)}</strong></div>
          <div className="p19-stat"><small>{L(lang, 'Succès', 'Achievements')}</small><strong>{unlocked.length} / {ACHIEVEMENTS.length}</strong></div>
        </div>
        {games.length === 0 ? (
          <p className="p19-sub">{L(lang, 'Aucune partie enregistrée pour l’instant. Jouez en compte complet pour alimenter vos statistiques.', 'No rounds recorded yet. Play on a full account to fill your stats.')}</p>
        ) : (
          <div className="p19-table-wrap">
            <table className="p19-table">
              <thead>
                <tr>
                  <th>{L(lang, 'Jeu', 'Game')}</th>
                  <th>{L(lang, 'Parties', 'Rounds')}</th>
                  <th>{L(lang, 'Victoires', 'Wins')}</th>
                  <th>{L(lang, 'Mises', 'Staked')}</th>
                  <th>{L(lang, 'Gains', 'Won')}</th>
                  <th>{L(lang, 'Plus gros gain', 'Biggest win')}</th>
                </tr>
              </thead>
              <tbody>
                {games.map(([g, st]) => (
                  <tr key={g}>
                    <td>{gameName(lang, g)}</td>
                    <td>{st.played}</td>
                    <td>{st.wins}</td>
                    <td>{formatChips(st.staked)}</td>
                    <td>{formatChips(st.won)}</td>
                    <td>{formatChips(st.bestWin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="p19-section">
        <h4>{L(lang, 'Succès', 'Achievements')} ({unlocked.length} / {ACHIEVEMENTS.length})</h4>
        <div className="p19-achievements">
          {ACHIEVEMENTS.map((a) => {
            const has = !!profile.achievements[a.id];
            return (
              <span key={a.id} className={`p19-achievement${has ? ' is-unlocked' : ''}`} title={L(lang, `${a.name} — ${a.description}`, a.description)}>
                <span aria-hidden="true">{has ? a.icon : '🔒'}</span> {L(lang, a.name, a.name)}
              </span>
            );
          })}
        </div>
      </section>
    </div>
  );
}
