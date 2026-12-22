import { useEffect, useMemo, useState } from 'react';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useBankBalance } from '../../economy/bank';
import { useGameStore } from '../../game/store';
import {
  ACHIEVEMENTS, AVATAR_ACCENT, AVATAR_EMOJI, DAILY_MISSIONS, DAILY_REWARDS, FREE_AVATARS, GAME_LABELS, SHOP_CATEGORIES, SHOP_ITEMS,
  TITLES, WEEKLY_MISSIONS, colorValue, dayKey, frameValue, levelProgress, titleLabel, titlesUnlockedBy,
} from '../../progression/catalog';
import {
  dailyState, missionClaimed, missionProgress, safetyNetState, achievementContext, equippedItemId, type ProfileData,
} from '../../progression/engine';
import { totalLevel, totalXp, useActiveProfile, useActiveServer, useProfile } from '../../progression/profileStore';
import {
  buyItemAction, claimDailyAction, claimMissionAction, claimSafetyAction, equipItemAction, fetchLeaderboard,
  updatePseudoAction, selectAvatarAction, type LeaderRow,
} from '../../progression/actions';
import { useOnlineStore } from '../../net/onlineStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import RankBadge from '../phase26/RankBadge';

export const HUB_PANELS = ['profile', 'wallet', 'leaderboard', 'missions', 'achievements', 'shop'] as const;
export type HubPanel = (typeof HUB_PANELS)[number];

type Tab = HubPanel;
const TABS: Array<{ id: Tab; label: string; labelEn: string; icon: string }> = [
  { id: 'profile', label: 'Profil', labelEn: 'Profile', icon: '👤' },
  { id: 'wallet', label: 'Portefeuille', labelEn: 'Wallet', icon: '💰' },
  { id: 'leaderboard', label: 'Classements', labelEn: 'Leaderboards', icon: '🏆' },
  { id: 'missions', label: 'Missions', labelEn: 'Missions', icon: '📜' },
  { id: 'achievements', label: 'Succès', labelEn: 'Achievements', icon: '🎖️' },
  { id: 'shop', label: 'Boutique', labelEn: 'Shop', icon: '🛍️' },
];

const AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper', 'dragon', 'unicorn', 'lion', 'panther', 'cobra', 'phoenix'];
const FRAME_LABEL: Record<string, string> = { classic: 'Classique', gold: 'Doré', neon: 'Néon', royal: 'Royal', floral: 'Floral' };
const FRAME_LABEL_EN: Record<string, string> = { classic: 'Classic', gold: 'Golden', neon: 'Neon', royal: 'Royal', floral: 'Floral' };

function timeAgo(at: number, lang: 'fr' | 'en'): string {
  const diff = Date.now() - at;
  if (diff < 60000) return L(lang, 'à l’instant', 'just now');
  if (diff < 3600000) return L(lang, `il y a ${Math.floor(diff / 60000)} min`, `${Math.floor(diff / 60000)} min ago`);
  if (diff < 86400000) return L(lang, `il y a ${Math.floor(diff / 3600000)} h`, `${Math.floor(diff / 3600000)} h ago`);
  return new Date(at).toLocaleDateString(L(lang, 'fr-FR', 'en-US'), { day: '2-digit', month: 'short' });
}

function Avatar({ avatar, frame, color, size = 64 }: { avatar: string; frame: string; color: string; size?: number }) {
  return (
    <span
      className={`prog-avatar prog-avatar--${frame}`}
      style={{ width: size, height: size, fontSize: size * 0.5, borderColor: color, boxShadow: `0 0 ${size * 0.25}px ${color}55`, color }}
      aria-hidden="true"
    >
      <span className="prog-avatar__emoji">{AVATAR_EMOJI[avatar] ?? '🎲'}</span>
    </span>
  );
}

/** Statistiques fusionnées solo (profil local) + en ligne (serveur). */
function combinedStats(profile: ProfileData, server: ReturnType<typeof useProfile.getState>['server']) {
  const local = profile.stats;
  const srv = server?.stats;
  const games: Record<string, { played: number; wins: number; losses: number; staked: number; won: number; bestWin: number }> = {};
  for (const [k, g] of Object.entries(local.games)) games[k] = { ...g };
  if (srv?.games) {
    for (const [k, g] of Object.entries(srv.games)) {
      const cur = games[k] ?? { played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0 };
      games[k] = {
        played: cur.played + g.played, wins: cur.wins + g.wins, losses: cur.losses + Math.max(0, g.played - g.wins),
        staked: cur.staked + g.staked, won: cur.won + g.won, bestWin: Math.max(cur.bestWin, g.bestWin),
      };
    }
  }
  return {
    played: local.played + (srv?.played ?? 0),
    wins: local.wins + (srv?.wins ?? 0),
    losses: local.losses + (srv?.losses ?? 0),
    staked: local.staked + (srv?.staked ?? 0),
    won: local.won + (srv?.won ?? 0),
    bestWin: Math.max(local.bestWin, srv?.bestWin ?? 0),
    games,
  };
}

export default function ProgressHub() {
  const panel = useGameStore((s) => s.panel);
  const active = HUB_PANELS.includes(panel as HubPanel) ? (panel as HubPanel) : null;
  const balance = useWallet((s) => s.balance);
  const profile = useActiveProfile();
  const status = useOnlineStore((s) => s.status);
  const title = profile.equipped.title;
  const lang = usePolish((s) => s.lang);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useGameStore.getState().closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  if (!active) return null;
  const tab = active;

  return (
    <div className="modal prog-modal" role="dialog" aria-modal="true" aria-labelledby="prog-title">
      <div className="modal__card prog-card">
        <header className="prog-head">
          <div>
            <p className="modal__eyebrow">Royale Casino · {status === 'online' ? L(lang, 'En ligne · progression synchronisée', 'Online · progress synced') : L(lang, 'Hors ligne · progression locale', 'Offline · local progress')}</p>
            <h2 id="prog-title" className="modal__title prog-head__title">
              {profile.name} <span className="prog-head__title-badge">{msg(lang, titleLabel(title))}</span>
            </h2>
          </div>
          <div className="prog-head__right">
            <span className="wallet-pill prog-wallet" title={L(lang, 'Solde unifié Royal Chips', 'Unified Royal Chips balance')}>
              <span className="wallet-pill__chip" aria-hidden="true" />
              <span className="wallet-pill__value">{formatChips(balance)}</span>
              <span className="wallet-pill__unit">RC</span>
            </span>
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer', 'Close')} onClick={() => useGameStore.getState().closePanel()}>
              ✕
            </button>
          </div>
        </header>

        <nav className="prog-tabs" role="tablist" aria-label={L(lang, 'Pages de progression', 'Progress pages')}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`prog-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => useGameStore.setState({ panel: t.id })}
            >
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.label, t.labelEn)}
            </button>
          ))}
        </nav>

        <div className="prog-body">
          {tab === 'profile' && <ProfileView />}
          {tab === 'wallet' && <WalletView />}
          {tab === 'leaderboard' && <LeaderboardView />}
          {tab === 'missions' && <MissionsView />}
          {tab === 'achievements' && <AchievementsView />}
          {tab === 'shop' && <ShopView />}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ PROFIL
function ProfileView() {
  const profile = useActiveProfile();
  const server = useActiveServer();
  const balance = useWallet((s) => s.balance);
  const [name, setName] = useState(profile.name);
  const [notice, setNotice] = useState('');
  const lang = usePolish((s) => s.lang);
  const [pickingTitle, setPickingTitle] = useState(false);

  const xp = totalXp(profile, server);
  const level = totalLevel(profile, server);
  const prog = levelProgress(xp);
  const unlockedTitles = Array.from(new Set([...profile.inventory, ...titlesUnlockedBy(level, profile.achievements)].filter((id) => id.startsWith('title-'))));
  const stats = combinedStats(profile, server);
  const fav = Object.entries(stats.games).sort((a, b) => b[1].played - a[1].played)[0];
  const badges = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]);

  const saveName = async () => {
    const res = await updatePseudoAction(name);
    setNotice(res.ok ? L(lang, 'Pseudo enregistré.', 'Nickname saved.') : msg(lang, res.error ?? L(lang, 'Pseudo refusé.', 'Nickname rejected.')));
  };

  const chooseTitle = async (id: string) => {
    const res = await equipItemAction(id);
    if (res.ok) setPickingTitle(false);
  };

  return (
    <div className="prog-view">
      <section className="prog-hero">
        <Avatar avatar={profile.equipped.avatar} frame={profile.equipped.frame} color={colorValue(profile.equipped.color)} size={92} />
        <div className="prog-hero__info">
          <div className="prog-hero__name">
            <strong>{profile.name}</strong>
            <button type="button" className="prog-link" onClick={() => setPickingTitle((v) => !v)}>
              ✎ {L(lang, 'Titre', 'Title')} : {msg(lang, titleLabel(profile.equipped.title))}
            </button>
          </div>
          <div className="prog-xp" aria-label={L(lang, `Niveau ${level}`, `Level ${level}`)}>
            <div className="prog-xp__bar">
              <span style={{ width: `${Math.round(prog.ratio * 100)}%` }} />
            </div>
            <small>
              {L(lang, 'Niveau', 'Level')} {level} · {formatChips(prog.into)} / {formatChips(prog.need)} XP · {formatChips(xp)} {L(lang, 'XP au total', 'XP total')}
            </small>
          </div>
          <RankBadge />
          {pickingTitle && (
            <div className="prog-title-list">
              {unlockedTitles.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`prog-chipbtn${profile.equipped.title === id ? ' is-active' : ''}`}
                  onClick={() => void chooseTitle(id)}
                >
                  {msg(lang, titleLabel(id))}
                </button>
              ))}
            </div>
          )}
          <div className="prog-name-edit">
            <input
              className="prog-input"
              value={name}
              maxLength={16}
              aria-label={L(lang, 'Pseudo', 'Nickname')}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveName(); }}
            />
            <button type="button" className="btn btn--ghost prog-btn-sm" onClick={() => void saveName()}>
              {L(lang, 'Enregistrer', 'Save')}
            </button>
            {notice && <span className="prog-msg">{notice}</span>}
          </div>
        </div>
      </section>

      <section className="prog-section">
        <h3>{L(lang, 'Avatar', 'Avatar')}</h3>
        <div className="prog-avatar-grid">
          {AVATARS.map((a) => {
            const owned = FREE_AVATARS.includes(a) || profile.inventory.includes(`avatar-${a}`);
            const active = profile.equipped.avatar === a;
            return (
              <button
                key={a}
                type="button"
                className={`prog-avatar-pick${active ? ' is-active' : ''}${owned ? '' : ' is-locked'}`}
                style={{ borderColor: active ? AVATAR_ACCENT[a] : undefined }}
                disabled={!owned}
                title={owned ? AVATAR_EMOJI[a] : L(lang, `${AVATAR_EMOJI[a]} — à débloquer dans la boutique`, `${AVATAR_EMOJI[a]} — unlock in the shop`)}
                onClick={() => void selectAvatarAction(a)}
              >
                <span aria-hidden="true">{AVATAR_EMOJI[a]}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="prog-stat-grid">
        <div className="prog-stat"><small>{L(lang, 'Parties', 'Rounds')}</small><strong>{formatChips(stats.played)}</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Victoires', 'Wins')}</small><strong>{formatChips(stats.wins)}</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Défaites', 'Losses')}</small><strong>{formatChips(stats.losses)}</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Gains virtuels cumulés', 'Total virtual winnings')}</small><strong>{formatChips(stats.won)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Plus gros gain', 'Biggest win')}</small><strong>{formatChips(stats.bestWin)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Activité préférée', 'Favourite game')}</small><strong>{fav ? msg(lang, GAME_LABELS[fav[0]] ?? fav[0]) : '—'}</strong></div>
      </section>

      <section className="prog-section">
        <h3>{L(lang, 'Statistiques par jeu', 'Stats by game')}</h3>
        {Object.keys(stats.games).length === 0 ? (
          <p className="prog-empty">{L(lang, 'Aucune partie jouée pour l’instant. Lancez-vous !', 'No rounds played yet. Give it a go!')}</p>
        ) : (
          <div className="prog-table-wrap">
            <table className="prog-table">
              <thead>
                <tr><th>{L(lang, 'Jeu', 'Game')}</th><th>{L(lang, 'Parties', 'Rounds')}</th><th>{L(lang, 'Victoires', 'Wins')}</th><th>{L(lang, 'Mises', 'Staked')}</th><th>{L(lang, 'Gains', 'Won')}</th><th>{L(lang, 'Plus gros gain', 'Biggest win')}</th></tr>
              </thead>
              <tbody>
                {Object.entries(stats.games).sort((a, b) => b[1].played - a[1].played).map(([game, g]) => (
                  <tr key={game}>
                    <td>{msg(lang, GAME_LABELS[game] ?? game)}</td>
                    <td>{g.played}</td>
                    <td>{g.wins}</td>
                    <td>{formatChips(g.staked)}</td>
                    <td>{formatChips(g.won)}</td>
                    <td>{formatChips(g.bestWin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="prog-section">
        <h3>{L(lang, 'Badges', 'Badges')} ({badges.length})</h3>
        <div className="prog-badges">
          {badges.length === 0 && <p className="prog-empty">{L(lang, 'Les succès débloqués apparaîtront ici.', 'Unlocked achievements will appear here.')}</p>}
          {badges.map((b) => (
            <span key={b.id} className="prog-badge" title={msg(lang, `${b.name} — ${b.description}`)}>
              {b.icon} <span>{msg(lang, b.name)}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="prog-section">
        <h3>{L(lang, 'Historique des parties', 'Round history')}</h3>
        <HistoryList profile={profile} limit={14} lang={lang} />
      </section>
      <p className="prog-foot">{L(lang, 'Solde actuel', 'Current balance')} : {formatChips(balance)} Royal Chips ({L(lang, 'monnaie virtuelle, sans valeur réelle', 'virtual currency, no real value')}).</p>
    </div>
  );
}

function HistoryList({ profile, limit, lang }: { profile: ProfileData; limit: number; lang: 'fr' | 'en' }) {
  const rows = profile.history.slice(0, limit);
  if (rows.length === 0) return <p className="prog-empty">{L(lang, 'Aucune partie enregistrée.', 'No rounds recorded.')}</p>;
  return (
    <ul className="prog-history">
      {rows.map((h) => (
        <li key={h.id} className="prog-history__row">
          <span className="prog-history__game">{msg(lang, GAME_LABELS[h.game] ?? h.label)}</span>
          <span className="prog-history__detail">{msg(lang, h.detail || h.label)}</span>
          <span className="prog-history__bet">{L(lang, 'Mise', 'Bet')} {formatChips(h.bet)}</span>
          <span className={`prog-history__net${h.net > 0 ? ' is-win' : h.net < 0 ? ' is-loss' : ''}`}>
            {h.net > 0 ? `+${formatChips(h.net)}` : formatChips(h.net)} RC
          </span>
          <span className="prog-history__date">{timeAgo(h.at, lang)}</span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ PORTEFEUILLE
const CHIP_DENOMS = [
  { value: 10, color: '#e7b64a', label: '10' },
  { value: 25, color: '#39c98a', label: '25' },
  { value: 50, color: '#5b9dff', label: '50' },
  { value: 100, color: '#ef5a6f', label: '100' },
  { value: 500, color: '#a78bfa', label: '500' },
];

function WalletView() {
  const balance = useWallet((s) => s.balance);
  const ledger = useWallet((s) => s.ledger);
  const profile = useActiveProfile();
  const server = useActiveServer();
  const [filter, setFilter] = useState<'all' | 'wins' | 'losses' | 'rewards'>('all');
  const lang = usePolish((s) => s.lang);
  const combined = combinedStats(profile, server);
  const history = profile.history;

  const today = dayKey();
  const recap = useMemo(() => {
    let gains = 0;
    let losses = 0;
    let rewards = 0;
    let bets = 0;
    for (const h of history) {
      if (dayKey(h.at) !== today) continue;
      bets += h.bet;
      if (h.net >= 0) gains += h.net; else losses += -h.net;
    }
    for (const e of ledger) {
      if (dayKey(e.at) !== today) continue;
      if (e.amount > 0) rewards += e.amount; else losses += -e.amount;
    }
    return { gains, losses, rewards, bets, net: gains + rewards - losses };
  }, [history, ledger, today]);

  const entries = useMemo(() => {
    type Row = { id: string; at: number; label: string; detail: string; amount: number; kind: 'win' | 'loss' | 'reward' | 'purchase' };
    const rows: Row[] = [];
    for (const h of history) {
      rows.push({ id: `h-${h.id}`, at: h.at, label: GAME_LABELS[h.game] ?? h.label, detail: `${L(lang, h.detail || h.label, h.detail || h.label)} · ${L(lang, `mise ${formatChips(h.bet)}`, `bet ${formatChips(h.bet)}`)}${h.source === 'online' ? L(lang, ' · en ligne', ' · online') : ''}`, amount: h.net, kind: h.net > 0 ? 'win' : h.net < 0 ? 'loss' : 'reward' });
    }
    for (const e of ledger) {
      const detail = e.kind === 'purchase' ? L(lang, 'Boutique', 'Shop')
        : e.kind === 'loan' ? L(lang, 'Banque · emprunt (sans plafond)', 'Bank · loan (no cap)')
        : e.kind === 'repay' ? L(lang, 'Banque · remboursement', 'Bank · repayment')
        : L(lang, 'Récompense', 'Reward');
      rows.push({ id: `l-${e.id}`, at: e.at, label: e.label, detail, amount: e.amount, kind: e.kind === 'purchase' ? 'purchase' : e.amount >= 0 ? 'reward' : 'loss' });
    }
    rows.sort((a, b) => b.at - a.at);
    if (filter === 'wins') return rows.filter((r) => r.kind === 'win' && r.amount > 0);
    if (filter === 'losses') return rows.filter((r) => r.amount < 0);
    if (filter === 'rewards') return rows.filter((r) => r.kind === 'reward');
    return rows;
  }, [history, ledger, filter, lang]);

  return (
    <div className="prog-view">
      <section className="prog-wallet-hero">
        <div>
          <small>{L(lang, 'Solde Royal Chips', 'Royal Chips balance')}</small>
          <strong className="prog-wallet-hero__value">{formatChips(balance)}</strong>
          <span className="prog-wallet-hero__unit">{L(lang, 'RC · monnaie virtuelle offerte', 'RC · free virtual currency')}</span>
        </div>
        <div className="prog-wallet-chips" aria-label={L(lang, 'Jetons virtuels', 'Virtual chips')}>
          {CHIP_DENOMS.map((c) => (
            <span key={c.value} className="prog-chip3d" style={{ ['--chip' as string]: c.color }} title={L(lang, `Jeton ${c.label} RC`, `${c.label} RC chip`)}>
              {c.label}
            </span>
          ))}
        </div>
      </section>

      <section className="prog-stat-grid">
        <div className="prog-stat"><small>{L(lang, 'Gains du jour', 'Won today')}</small><strong className="is-win">+{formatChips(recap.gains + recap.rewards)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Pertes du jour', 'Lost today')}</small><strong className="is-loss">−{formatChips(recap.losses)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Net du jour', 'Net today')}</small><strong className={recap.net >= 0 ? 'is-win' : 'is-loss'}>{recap.net >= 0 ? '+' : ''}{formatChips(recap.net)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Gains cumulés (parties)', 'Total winnings (rounds)')}</small><strong>{formatChips(combined.won)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Total misé', 'Total staked')}</small><strong>{formatChips(combined.staked)} RC</strong></div>
        <div className="prog-stat"><small>{L(lang, 'Plus gros gain', 'Biggest win')}</small><strong>{formatChips(combined.bestWin)} RC</strong></div>
      </section>

      <SafetyNetBanner />

      <section className="prog-section">
        <div className="prog-section__head">
          <h3>{L(lang, 'Historique', 'History')}</h3>
          <div className="prog-chip-tabs" role="tablist" aria-label={L(lang, 'Filtre historique', 'History filter')}>
            {([['all', 'Tout', 'All'], ['wins', 'Gains', 'Wins'], ['losses', 'Pertes', 'Losses'], ['rewards', 'Récompenses', 'Rewards']] as const).map(([id, label, labelEn]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} className={`prog-chipbtn${filter === id ? ' is-active' : ''}`} onClick={() => setFilter(id)}>
                {L(lang, label, labelEn)}
              </button>
            ))}
          </div>
        </div>
        {entries.length === 0 ? (
          <p className="prog-empty">{L(lang, 'Aucune opération pour ce filtre.', 'No transactions for this filter.')}</p>
        ) : (
          <ul className="prog-history">
            {entries.slice(0, 40).map((r) => (
              <li key={r.id} className="prog-history__row">
                <span className="prog-history__game">{r.label}</span>
                <span className="prog-history__detail">{r.detail}</span>
                <span className={`prog-history__net${r.amount > 0 ? ' is-win' : r.amount < 0 ? ' is-loss' : ''}`}>
                  {r.amount > 0 ? `+${formatChips(r.amount)}` : formatChips(r.amount)} RC
                </span>
                <span className="prog-history__date">{timeAgo(r.at, lang)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SafetyNetBanner() {
  const profile = useActiveProfile();
  const balance = useWallet((s) => s.balance);
  const [busy, setBusy] = useState(false);
  const lang = usePolish((s) => s.lang);
  const state = safetyNetState(profile, balance);
  if (!state.available && !state.claimedToday) return null;
  return (
    <section className={`prog-safety${state.available ? ' is-available' : ''}`}>
      <span aria-hidden="true">🛟</span>
      <div>
        <strong>{L(lang, 'Filet de sécurité', 'Safety net')}</strong>
        <p>
          {state.available
            ? L(lang, 'Votre solde est bas : recevez 200 RC offerts pour continuer à jouer (une fois par jour).', 'Your balance is low: get 200 free RC to keep playing (once a day).')
            : L(lang, 'Filet de sécurité déjà utilisé aujourd’hui. Revenez demain si besoin.', 'Safety net already used today. Come back tomorrow if needed.')}
        </p>
      </div>
      {state.available && (
        <button
          type="button"
          className="btn btn--gold prog-btn-sm"
          disabled={busy}
          onClick={() => { setBusy(true); void claimSafetyAction().finally(() => setBusy(false)); }}
        >
          {L(lang, 'Réclamer 200 RC', 'Claim 200 RC')}
        </button>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ CLASSEMENTS
const LB_KINDS = [
  { id: 'fortune', label: 'Fortunes', labelEn: 'Fortune' },
  { id: 'gains', label: 'Gains', labelEn: 'Winnings' },
  { id: 'wins', label: 'Victoires', labelEn: 'Wins' },
] as const;
const LB_GAMES: Array<{ id: string | null; label: string; labelEn: string }> = [
  { id: null, label: 'Global', labelEn: 'All games' }, { id: 'roulette', label: 'Roulette', labelEn: 'Roulette' }, { id: 'blackjack', label: 'Blackjack', labelEn: 'Blackjack' },
  { id: 'poker', label: 'Poker', labelEn: 'Poker' }, { id: 'baccarat', label: 'Baccarat', labelEn: 'Baccarat' }, { id: 'craps', label: 'Craps', labelEn: 'Craps' }, { id: 'slots', label: 'Machines à sous', labelEn: 'Slots' },
];

function LeaderboardView() {
  const [kind, setKind] = useState<'fortune' | 'gains' | 'wins'>('fortune');
  const [game, setGame] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; rows: LeaderRow[]; source: 'online' | 'local' } | null>(null);
  const onlineStatus = useOnlineStore((s) => s.status);
  const balance = useWallet((s) => s.balance);
  const profile = useActiveProfile();
  const server = useActiveServer();
  const lang = usePolish((s) => s.lang);
  const key = `${game ?? 'global'}:${kind}:${onlineStatus}:${balance}:${profile.stats.played}:${profile.stats.wins}`;

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard(game ? 'wins' : kind, game).then((res) => {
      if (!cancelled) setResult({ key, rows: res.rows, source: res.source });
    });
    return () => { cancelled = true; };
  }, [key, kind, game]);
  const rows = result?.rows ?? [];
  const source = result?.source ?? 'local';
  const loading = result?.key !== key;

  const valueLabel = game ? `${L(lang, 'Victoires', 'Wins')} · ${msg(lang, GAME_LABELS[game] ?? game)}` : kind === 'fortune' ? L(lang, 'Fortune (Royal Chips)', 'Fortune (Royal Chips)') : kind === 'gains' ? L(lang, 'Gains virtuels cumulés', 'Total virtual winnings') : L(lang, 'Victoires', 'Wins');
  const myXp = totalXp(profile, server);

  return (
    <div className="prog-view">
      <div className="prog-lb-controls">
        <div className="prog-chip-tabs" role="tablist" aria-label={L(lang, 'Type de classement', 'Leaderboard type')}>
          {LB_KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id && !game} className={`prog-chipbtn${kind === k.id && !game ? ' is-active' : ''}`} onClick={() => { setGame(null); setKind(k.id); }}>
              {L(lang, k.label, k.labelEn)}
            </button>
          ))}
        </div>
        <div className="prog-chip-tabs" role="tablist" aria-label={L(lang, 'Jeu', 'Game')}>
          {LB_GAMES.map((g) => (
            <button key={g.id ?? 'all'} type="button" role="tab" aria-selected={game === g.id} className={`prog-chipbtn${game === g.id ? ' is-active' : ''}`} onClick={() => setGame(g.id)}>
              {L(lang, g.label, g.labelEn)}
            </button>
          ))}
        </div>
      </div>
      <p className="prog-lb-source">
        {source === 'online' ? L(lang, '🏆 Joueurs réels connectés au serveur', '🏆 Real players connected to the server') : L(lang, '🎮 Classement local (vous et les rivaux du casino)', '🎮 Local leaderboard (you and the casino rivals)')} · {valueLabel}
      </p>
      {loading ? (
        <p className="prog-empty">{L(lang, 'Chargement du classement…', 'Loading leaderboard…')}</p>
      ) : rows.length === 0 ? (
        <p className="prog-empty">{L(lang, 'Aucun joueur classé pour ce filtre.', 'No ranked players for this filter.')}</p>
      ) : (
        <ol className="prog-lb">
          {rows.map((r, i) => {
            const lvl = r.id === 'me' ? totalLevel(profile, server) : r.level;
            return (
              <li key={`${r.id}-${i}`} className={`prog-lb__row${r.me ? ' is-me' : ''}${i < 3 ? ` is-top${i + 1}` : ''}`}>
                <span className="prog-lb__rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                <Avatar avatar={r.avatar} frame="classic" color={AVATAR_ACCENT[r.avatar] ?? '#e7b64a'} size={38} />
                <span className="prog-lb__who">
                  <strong>{msg(lang, r.name)}{r.me ? L(lang, ' (vous)', ' (you)') : ''}</strong>
                  <small>{msg(lang, r.title ?? titleLabel(profile.equipped.title))} · {L(lang, 'Niv.', 'Lv.')} {lvl}{r.id === 'me' && myXp >= 0 ? '' : ''}</small>
                </span>
                <span className="prog-lb__value">{formatChips(r.value)} <small>{game || kind === 'wins' ? L(lang, 'victoires', 'wins') : 'RC'}</small></span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ MISSIONS & RÉCOMPENSES
function MissionsView() {
  const profile = useActiveProfile();
  const balance = useWallet((s) => s.balance);
  const lang = usePolish((s) => s.lang);
  const [busy, setBusy] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const daily = dailyState(profile, now);
  const today = dayKey(now);

  const claimDailyReward = async () => {
    setBusy('daily');
    await claimDailyAction();
    setBusy(null);
  };

  const claim = async (id: string) => {
    setBusy(id);
    await claimMissionAction(id);
    setBusy(null);
  };

  const renderMission = (m: (typeof DAILY_MISSIONS)[number] | (typeof WEEKLY_MISSIONS)[number]) => {
    const prog = missionProgress(profile, m);
    const claimed = missionClaimed(profile, m);
    const done = prog >= m.target;
    return (
      <li key={m.id} className={`prog-mission${claimed ? ' is-claimed' : done ? ' is-done' : ''}`}>
        <span className="prog-mission__icon" aria-hidden="true">{m.icon}</span>
        <div className="prog-mission__info">
          <strong>{msg(lang, m.name)}</strong>
          <small>{msg(lang, m.description)}</small>
          <div className="prog-xp__bar prog-mission__bar">
            <span style={{ width: `${Math.min(100, Math.round((prog / m.target) * 100))}%` }} />
          </div>
          <small>{Math.min(prog, m.target)} / {m.target} · +{m.reward} RC · +{m.xp} XP</small>
        </div>
        {claimed ? (
          <span className="prog-mission__done">✓ {L(lang, 'Réclamée', 'Claimed')}</span>
        ) : (
          <button type="button" className={`btn prog-btn-sm ${done ? 'btn--gold' : 'btn--ghost'}`} disabled={!done || busy === m.id} onClick={() => void claim(m.id)}>
            {done ? (busy === m.id ? '…' : L(lang, 'Réclamer', 'Claim')) : L(lang, 'En cours', 'In progress')}
          </button>
        )}
      </li>
    );
  };

  const lastDay = profile.daily.lastDay;
  const continuedTomorrow = lastDay === today || lastDay === dayKey(now - 86400000);

  return (
    <div className="prog-view">
      <section className="prog-daily">
        <div className="prog-section__head">
          <h3>🎁 {L(lang, 'Récompense quotidienne', 'Daily reward')}</h3>
          <span className="prog-daily__streak">
            {L(lang, 'Série', 'Streak')} : {profile.daily.streak} {L(lang, profile.daily.streak > 1 ? 'jours' : 'jour', profile.daily.streak > 1 ? 'days' : 'day')}
          </span>
        </div>
        <div className="prog-daily__days">
          {DAILY_REWARDS.map((r) => {
            const isNext = daily.nextDay === r.day && !daily.claimedToday;
            const passed = daily.claimedToday ? r.day <= daily.nextDay || daily.nextDay === 1 : r.day < daily.nextDay;
            const isDay7 = r.day === 7;
            return (
              <div key={r.day} className={`prog-day${isNext ? ' is-next' : ''}${passed && !isNext ? ' is-passed' : ''}${isDay7 ? ' is-jackpot' : ''}`}>
                <small>{L(lang, 'Jour', 'Day')} {r.day}</small>
                <strong>{isDay7 ? '💎' : '🪙'} {r.rc}</strong>
                <small>RC</small>
              </div>
            );
          })}
        </div>
        <div className="prog-daily__actions">
          <button type="button" className="btn btn--gold" disabled={daily.claimedToday || busy === 'daily'} onClick={() => void claimDailyReward()}>
            {daily.claimedToday ? L(lang, '✓ Récompense du jour réclamée', '✓ Daily reward claimed') : busy === 'daily' ? '…' : L(lang, `Réclamer ${daily.rc} RC (jour ${daily.nextDay})`, `Claim ${daily.rc} RC (day ${daily.nextDay})`)}
          </button>
          <p className="prog-hint">
            {daily.claimedToday
              ? continuedTomorrow ? L(lang, 'Revenez demain pour prolonger votre série.', 'Come back tomorrow to extend your streak.') : L(lang, 'Revenez demain pour continuer votre série.', 'Come back tomorrow to continue your streak.')
              : L(lang, 'Une récompense par jour, de plus en plus généreuse jusqu’au 7e jour (1 000 RC).', 'One reward per day, growing until day 7 (1,000 RC).')}
          </p>
        </div>
      </section>

      <section className="prog-section">
        <h3>📜 {L(lang, 'Missions journalières', 'Daily missions')} <small>· {L(lang, 'remises à zéro chaque jour', 'reset every day')}</small></h3>
        <ul className="prog-missions">{DAILY_MISSIONS.map(renderMission)}</ul>
      </section>
      <section className="prog-section">
        <h3>🗓️ {L(lang, 'Missions hebdomadaires', 'Weekly missions')} <small>· {L(lang, 'remises à zéro le lundi', 'reset on Monday')}</small></h3>
        <ul className="prog-missions">{WEEKLY_MISSIONS.map(renderMission)}</ul>
      </section>
      <p className="prog-foot">{L(lang, 'Bonus de connexion quotidien : 50 RC offerts à la première visite de la journée, même sans réclamer.', 'Daily login bonus: 50 free RC on your first visit of the day, even without claiming.')} {L(lang, 'Solde', 'Balance')} : {formatChips(balance)} RC.</p>
    </div>
  );
}

// ------------------------------------------------------------------ SUCCÈS
function AchievementsView() {
  const profile = useActiveProfile();
  const server = useActiveServer();
  const balance = useWallet((s) => s.balance);
  const lang = usePolish((s) => s.lang);
  const xp = totalXp(profile, server);
  const ctx = achievementContext(profile, balance, xp - profile.xp);
  const unlockedCount = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;

  return (
    <div className="prog-view">
      <section className="prog-ach-head">
        <div>
          <strong>{unlockedCount} / {ACHIEVEMENTS.length} {L(lang, 'succès débloqués', 'achievements unlocked')}</strong>
          <div className="prog-xp__bar"><span style={{ width: `${Math.round((unlockedCount / ACHIEVEMENTS.length) * 100)}%` }} /></div>
        </div>
        <small>{L(lang, 'Les badges s’affichent sur votre profil et pour les joueurs en ligne.', 'Badges show on your profile and to online players.')}</small>
      </section>
      <div className="prog-ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const unlockedAt = profile.achievements[a.id];
          const { value, target } = a.progress(ctx);
          const done = !!unlockedAt;
          return (
            <article key={a.id} className={`prog-ach${done ? ' is-unlocked' : ''}`}>
              <span className="prog-ach__icon" aria-hidden="true">{done ? a.icon : '🔒'}</span>
              <div className="prog-ach__info">
                <strong>{msg(lang, a.name)}</strong>
                <small>{msg(lang, a.description)}</small>
                <div className="prog-xp__bar prog-ach__bar"><span style={{ width: `${Math.round((value / target) * 100)}%` }} /></div>
                <small>
                  {done ? L(lang, `✓ Débloqué le ${new Date(unlockedAt).toLocaleDateString('fr-FR')}`, `✓ Unlocked on ${new Date(unlockedAt).toLocaleDateString('en-US')}`) : `${Math.min(value, target)} / ${target}`} · +{a.xp} XP{a.reward ? ` · +${a.reward} RC` : ''}
                </small>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ BOUTIQUE
function ShopView() {
  const profile = useActiveProfile();
  const balance = useBankBalance();
  const server = useActiveServer();
  const [cat, setCat] = useState<string>('avatar');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const lang = usePolish((s) => s.lang);
  const level = totalLevel(profile, server);

  const items = useMemo(() => {
    if (cat === 'title') {
      const extra = TITLES.filter((t) => t.unlock).map((t) => ({
        id: t.id, category: 'title' as const, name: t.label, value: t.id, price: 0,
        description: t.unlock?.kind === 'level' ? L(lang, `Débloqué au niveau ${t.unlock.level}.`, `Unlocked at level ${t.unlock.level}.`) : L(lang, 'Débloqué par un succès.', 'Unlocked by an achievement.'),
      }));
      return [
        ...SHOP_ITEMS.filter((i) => i.category === 'title' && (!i.eventOnly || profile.inventory.includes(i.id))),
        ...extra,
      ];
    }
    return SHOP_ITEMS.filter((i) => i.category === cat);
  }, [cat, lang]);

  const equippedId = equippedItemId(profile.equipped, cat) || (cat === 'title' ? profile.equipped.title : '');
  const unlockedTitles = titlesUnlockedBy(level, profile.achievements);

  const buy = async (id: string) => {
    setBusy(id);
    setError('');
    const res = await buyItemAction(id);
    if (!res.ok) setError(msg(lang, res.error ?? L(lang, 'Achat impossible.', 'Purchase failed.')));
    setBusy(null);
  };
  const equip = async (id: string) => {
    setBusy(id);
    setError('');
    const res = await equipItemAction(id);
    if (!res.ok) setError(msg(lang, res.error ?? L(lang, 'Équipement impossible.', 'Could not equip item.')));
    setBusy(null);
  };
  const unequipEmote = async () => {
    setBusy('emote-default');
    await equipItemAction('emote-default');
    setBusy(null);
  };

  return (
    <div className="prog-view">
      <div className="prog-chip-tabs prog-shop-cats" role="tablist" aria-label={L(lang, 'Catégories boutique', 'Shop categories')}>
        {SHOP_CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`prog-chipbtn${cat === c.id ? ' is-active' : ''}`} onClick={() => { setCat(c.id); setError(''); }}>
            {msg(lang, c.label)}
          </button>
        ))}
      </div>
      <p className="prog-hint">{L(lang, 'Achats en Royal Chips uniquement (monnaie virtuelle offerte). Objets 100 % cosmétiques : aucun avantage de jeu.', 'Purchases in Royal Chips only (free virtual currency). 100% cosmetic items: no gameplay advantage.')}</p>
      {error && <p className="prog-error" role="alert">{error}</p>}
      <div className="prog-shop-grid">
        {items.map((item) => {
          const owned = profile.inventory.includes(item.id);
          const isEquipped = equippedId === item.id;
          const titleDef = item.category === 'title' ? TITLES.find((t) => t.id === item.id) : undefined;
          const lockedTitle = !!titleDef?.unlock && !unlockedTitles.includes(item.id);
          const tooExpensive = item.price > balance;
          const swatch = item.category === 'color' ? item.value : item.category === 'avatar' ? AVATAR_ACCENT[item.value] : undefined;
          return (
            <article key={item.id} className={`prog-shop-item${isEquipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ''}`}>
              <div className="prog-shop-item__preview">
                {item.category === 'avatar' && <Avatar avatar={item.value} frame={profile.equipped.frame} color={colorValue(profile.equipped.color)} size={52} />}
                {item.category === 'color' && <span className="prog-swatch" style={{ background: item.value }} />}
                {item.category === 'frame' && <span className={`prog-frame-preview prog-avatar--${item.value}`}>🦊</span>}
                {item.category === 'title' && <span className="prog-shop-item__emoji">🏷️</span>}
                {item.category === 'emote' && <span className="prog-shop-item__emoji">{item.emoji ?? '😀'}</span>}
                {item.category === 'victory' && <span className="prog-shop-item__emoji">{item.emoji ?? '✨'}</span>}
                {item.category === 'table' && (
                  <span className="prog-felt" style={{ background: item.value === 'classic' ? '#123b2c' : item.value === 'bordeaux' ? '#4a1224' : item.value === 'night' ? '#10224a' : '#2a2214' }} />
                )}
              </div>
              <div className="prog-shop-item__info">
                <strong>{msg(lang, item.name)}</strong>
                <small>{msg(lang, item.description)}</small>
                {swatch && <small className="prog-shop-item__hex">{item.value}</small>}
              </div>
              <div className="prog-shop-item__actions">
                {owned ? (
                  <button type="button" className={`btn prog-btn-sm ${isEquipped ? 'btn--gold' : 'btn--ghost'}`} disabled={isEquipped || busy === item.id} onClick={() => void equip(item.id)}>
                    {isEquipped ? L(lang, '✓ Équipé', '✓ Equipped') : L(lang, 'Équiper', 'Equip')}
                  </button>
                ) : lockedTitle ? (
                  <span className="prog-locked">{msg(lang, item.description)}</span>
                ) : (
                  <button type="button" className="btn btn--gold prog-btn-sm" disabled={tooExpensive || busy === item.id} onClick={() => void buy(item.id)} title={tooExpensive ? L(lang, 'Solde insuffisant', 'Not enough chips') : undefined}>
                    {item.price === 0 ? L(lang, 'Obtenir', 'Get') : `${formatChips(item.price)} RC`}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {cat === 'emote' && equippedId !== 'emote-default' && equippedId !== '' && (
        <button type="button" className="btn btn--ghost prog-btn-sm" disabled={busy === 'emote-default'} onClick={() => void unequipEmote()}>
          {L(lang, 'Retirer les émotes personnalisées', 'Unequip custom emotes')}
        </button>
      )}
      <p className="prog-foot">{L(lang, 'Cadre équipé', 'Equipped frame')} : {L(lang, FRAME_LABEL[frameValue(profile.equipped.frame)] ?? 'Classique', FRAME_LABEL_EN[frameValue(profile.equipped.frame)] ?? 'Classic')} · {L(lang, 'Progression de la collection', 'Collection progress')} : {profile.inventory.length} {L(lang, 'objets', 'items')}.</p>
    </div>
  );
}
