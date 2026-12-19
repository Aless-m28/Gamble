import { useEffect, useMemo, useState } from 'react';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import {
  ACHIEVEMENTS, AVATAR_ACCENT, AVATAR_EMOJI, DAILY_MISSIONS, DAILY_REWARDS, FREE_AVATARS, GAME_LABELS, SHOP_CATEGORIES, SHOP_ITEMS,
  TITLES, WEEKLY_MISSIONS, colorValue, dayKey, frameValue, levelProgress, titleLabel, titlesUnlockedBy,
} from '../../progression/catalog';
import {
  dailyState, missionClaimed, missionProgress, safetyNetState, achievementContext, equippedItemId, type ProfileData,
} from '../../progression/engine';
import { totalLevel, totalXp, useProfile } from '../../progression/profileStore';
import {
  buyItemAction, claimDailyAction, claimMissionAction, claimSafetyAction, equipItemAction, fetchLeaderboard,
  updatePseudoAction, selectAvatarAction, type LeaderRow,
} from '../../progression/actions';
import { useOnlineStore } from '../../net/onlineStore';

export const HUB_PANELS = ['profile', 'wallet', 'leaderboard', 'missions', 'achievements', 'shop'] as const;
export type HubPanel = (typeof HUB_PANELS)[number];

type Tab = HubPanel;
const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'profile', label: 'Profil', icon: '👤' },
  { id: 'wallet', label: 'Portefeuille', icon: '💰' },
  { id: 'leaderboard', label: 'Classements', icon: '🏆' },
  { id: 'missions', label: 'Missions', icon: '📜' },
  { id: 'achievements', label: 'Succès', icon: '🎖️' },
  { id: 'shop', label: 'Boutique', icon: '🛍️' },
];

const AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper', 'dragon', 'unicorn', 'lion', 'panther', 'cobra', 'phoenix'];
const FRAME_LABEL: Record<string, string> = { classic: 'Classique', gold: 'Doré', neon: 'Néon', royal: 'Royal', floral: 'Floral' };

function timeAgo(at: number): string {
  const diff = Date.now() - at;
  if (diff < 60000) return 'à l’instant';
  if (diff < 3600000) return `il y a ${Math.floor(diff / 60000)} min`;
  if (diff < 86400000) return `il y a ${Math.floor(diff / 3600000)} h`;
  return new Date(at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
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
  const profile = useProfile((s) => s.profile);
  const status = useOnlineStore((s) => s.status);
  const title = useProfile((s) => s.profile.equipped.title);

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
            <p className="modal__eyebrow">Royale Casino · {status === 'online' ? 'En ligne · progression synchronisée' : 'Hors ligne · progression locale'}</p>
            <h2 id="prog-title" className="modal__title prog-head__title">
              {profile.name} <span className="prog-head__title-badge">{titleLabel(title)}</span>
            </h2>
          </div>
          <div className="prog-head__right">
            <span className="wallet-pill prog-wallet" title="Solde unifié Royal Chips">
              <span className="wallet-pill__chip" aria-hidden="true" />
              <span className="wallet-pill__value">{formatChips(balance)}</span>
              <span className="wallet-pill__unit">RC</span>
            </span>
            <button type="button" className="prog-close" aria-label="Fermer" onClick={() => useGameStore.getState().closePanel()}>
              ✕
            </button>
          </div>
        </header>

        <nav className="prog-tabs" role="tablist" aria-label="Pages de progression">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`prog-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => useGameStore.setState({ panel: t.id })}
            >
              <span aria-hidden="true">{t.icon}</span> {t.label}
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
  const profile = useProfile((s) => s.profile);
  const server = useProfile((s) => s.server);
  const balance = useWallet((s) => s.balance);
  const [name, setName] = useState(profile.name);
  const [msg, setMsg] = useState('');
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
    setMsg(res.ok ? 'Pseudo enregistré.' : res.error ?? 'Pseudo refusé.');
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
              ✎ Titre : {titleLabel(profile.equipped.title)}
            </button>
          </div>
          <div className="prog-xp" aria-label={`Niveau ${level}`}>
            <div className="prog-xp__bar">
              <span style={{ width: `${Math.round(prog.ratio * 100)}%` }} />
            </div>
            <small>
              Niveau {level} · {formatChips(prog.into)} / {formatChips(prog.need)} XP · {formatChips(xp)} XP au total
            </small>
          </div>
          {pickingTitle && (
            <div className="prog-title-list">
              {unlockedTitles.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`prog-chipbtn${profile.equipped.title === id ? ' is-active' : ''}`}
                  onClick={() => void chooseTitle(id)}
                >
                  {titleLabel(id)}
                </button>
              ))}
            </div>
          )}
          <div className="prog-name-edit">
            <input
              className="prog-input"
              value={name}
              maxLength={16}
              aria-label="Pseudo"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveName(); }}
            />
            <button type="button" className="btn btn--ghost prog-btn-sm" onClick={() => void saveName()}>
              Enregistrer
            </button>
            {msg && <span className="prog-msg">{msg}</span>}
          </div>
        </div>
      </section>

      <section className="prog-section">
        <h3>Avatar</h3>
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
                title={owned ? AVATAR_EMOJI[a] : `${AVATAR_EMOJI[a]} — à débloquer dans la boutique`}
                onClick={() => void selectAvatarAction(a)}
              >
                <span aria-hidden="true">{AVATAR_EMOJI[a]}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="prog-stat-grid">
        <div className="prog-stat"><small>Parties</small><strong>{formatChips(stats.played)}</strong></div>
        <div className="prog-stat"><small>Victoires</small><strong>{formatChips(stats.wins)}</strong></div>
        <div className="prog-stat"><small>Défaites</small><strong>{formatChips(stats.losses)}</strong></div>
        <div className="prog-stat"><small>Gains virtuels cumulés</small><strong>{formatChips(stats.won)} RC</strong></div>
        <div className="prog-stat"><small>Plus gros gain</small><strong>{formatChips(stats.bestWin)} RC</strong></div>
        <div className="prog-stat"><small>Activité préférée</small><strong>{fav ? GAME_LABELS[fav[0]] ?? fav[0] : '—'}</strong></div>
      </section>

      <section className="prog-section">
        <h3>Statistiques par jeu</h3>
        {Object.keys(stats.games).length === 0 ? (
          <p className="prog-empty">Aucune partie jouée pour l’instant. Lancez-vous !</p>
        ) : (
          <div className="prog-table-wrap">
            <table className="prog-table">
              <thead>
                <tr><th>Jeu</th><th>Parties</th><th>Victoires</th><th>Mises</th><th>Gains</th><th>Plus gros gain</th></tr>
              </thead>
              <tbody>
                {Object.entries(stats.games).sort((a, b) => b[1].played - a[1].played).map(([game, g]) => (
                  <tr key={game}>
                    <td>{GAME_LABELS[game] ?? game}</td>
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
        <h3>Badges ({badges.length})</h3>
        <div className="prog-badges">
          {badges.length === 0 && <p className="prog-empty">Les succès débloqués apparaîtront ici.</p>}
          {badges.map((b) => (
            <span key={b.id} className="prog-badge" title={`${b.name} — ${b.description}`}>
              {b.icon} <span>{b.name}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="prog-section">
        <h3>Historique des parties</h3>
        <HistoryList profile={profile} limit={14} />
      </section>
      <p className="prog-foot">Solde actuel : {formatChips(balance)} Royal Chips (monnaie virtuelle, sans valeur réelle).</p>
    </div>
  );
}

function HistoryList({ profile, limit }: { profile: ProfileData; limit: number }) {
  const rows = profile.history.slice(0, limit);
  if (rows.length === 0) return <p className="prog-empty">Aucune partie enregistrée.</p>;
  return (
    <ul className="prog-history">
      {rows.map((h) => (
        <li key={h.id} className="prog-history__row">
          <span className="prog-history__game">{GAME_LABELS[h.game] ?? h.label}</span>
          <span className="prog-history__detail">{h.detail || h.label}</span>
          <span className="prog-history__bet">Mise {formatChips(h.bet)}</span>
          <span className={`prog-history__net${h.net > 0 ? ' is-win' : h.net < 0 ? ' is-loss' : ''}`}>
            {h.net > 0 ? `+${formatChips(h.net)}` : formatChips(h.net)} RC
          </span>
          <span className="prog-history__date">{timeAgo(h.at)}</span>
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
  const profile = useProfile((s) => s.profile);
  const server = useProfile((s) => s.server);
  const [filter, setFilter] = useState<'all' | 'wins' | 'losses' | 'rewards'>('all');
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
      rows.push({ id: `h-${h.id}`, at: h.at, label: GAME_LABELS[h.game] ?? h.label, detail: `${h.detail || h.label} · mise ${formatChips(h.bet)}${h.source === 'online' ? ' · en ligne' : ''}`, amount: h.net, kind: h.net > 0 ? 'win' : h.net < 0 ? 'loss' : 'reward' });
    }
    for (const e of ledger) {
      rows.push({ id: `l-${e.id}`, at: e.at, label: e.label, detail: e.kind === 'purchase' ? 'Boutique' : 'Récompense', amount: e.amount, kind: e.kind === 'purchase' ? 'purchase' : e.amount >= 0 ? 'reward' : 'loss' });
    }
    rows.sort((a, b) => b.at - a.at);
    if (filter === 'wins') return rows.filter((r) => r.kind === 'win' && r.amount > 0);
    if (filter === 'losses') return rows.filter((r) => r.amount < 0);
    if (filter === 'rewards') return rows.filter((r) => r.kind === 'reward');
    return rows;
  }, [history, ledger, filter]);

  return (
    <div className="prog-view">
      <section className="prog-wallet-hero">
        <div>
          <small>Solde Royal Chips</small>
          <strong className="prog-wallet-hero__value">{formatChips(balance)}</strong>
          <span className="prog-wallet-hero__unit">RC · monnaie virtuelle offerte</span>
        </div>
        <div className="prog-wallet-chips" aria-label="Jetons virtuels">
          {CHIP_DENOMS.map((c) => (
            <span key={c.value} className="prog-chip3d" style={{ ['--chip' as string]: c.color }} title={`Jeton ${c.label} RC`}>
              {c.label}
            </span>
          ))}
        </div>
      </section>

      <section className="prog-stat-grid">
        <div className="prog-stat"><small>Gains du jour</small><strong className="is-win">+{formatChips(recap.gains + recap.rewards)} RC</strong></div>
        <div className="prog-stat"><small>Pertes du jour</small><strong className="is-loss">−{formatChips(recap.losses)} RC</strong></div>
        <div className="prog-stat"><small>Net du jour</small><strong className={recap.net >= 0 ? 'is-win' : 'is-loss'}>{recap.net >= 0 ? '+' : ''}{formatChips(recap.net)} RC</strong></div>
        <div className="prog-stat"><small>Gains cumulés (parties)</small><strong>{formatChips(combined.won)} RC</strong></div>
        <div className="prog-stat"><small>Total misé</small><strong>{formatChips(combined.staked)} RC</strong></div>
        <div className="prog-stat"><small>Plus gros gain</small><strong>{formatChips(combined.bestWin)} RC</strong></div>
      </section>

      <SafetyNetBanner />

      <section className="prog-section">
        <div className="prog-section__head">
          <h3>Historique</h3>
          <div className="prog-chip-tabs" role="tablist" aria-label="Filtre historique">
            {([['all', 'Tout'], ['wins', 'Gains'], ['losses', 'Pertes'], ['rewards', 'Récompenses']] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} className={`prog-chipbtn${filter === id ? ' is-active' : ''}`} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {entries.length === 0 ? (
          <p className="prog-empty">Aucune opération pour ce filtre.</p>
        ) : (
          <ul className="prog-history">
            {entries.slice(0, 40).map((r) => (
              <li key={r.id} className="prog-history__row">
                <span className="prog-history__game">{r.label}</span>
                <span className="prog-history__detail">{r.detail}</span>
                <span className={`prog-history__net${r.amount > 0 ? ' is-win' : r.amount < 0 ? ' is-loss' : ''}`}>
                  {r.amount > 0 ? `+${formatChips(r.amount)}` : formatChips(r.amount)} RC
                </span>
                <span className="prog-history__date">{timeAgo(r.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SafetyNetBanner() {
  const profile = useProfile((s) => s.profile);
  const balance = useWallet((s) => s.balance);
  const [busy, setBusy] = useState(false);
  const state = safetyNetState(profile, balance);
  if (!state.available && !state.claimedToday) return null;
  return (
    <section className={`prog-safety${state.available ? ' is-available' : ''}`}>
      <span aria-hidden="true">🛟</span>
      <div>
        <strong>Filet de sécurité</strong>
        <p>
          {state.available
            ? 'Votre solde est bas : recevez 200 RC offerts pour continuer à jouer (une fois par jour).'
            : 'Filet de sécurité déjà utilisé aujourd’hui. Revenez demain si besoin.'}
        </p>
      </div>
      {state.available && (
        <button
          type="button"
          className="btn btn--gold prog-btn-sm"
          disabled={busy}
          onClick={() => { setBusy(true); void claimSafetyAction().finally(() => setBusy(false)); }}
        >
          Réclamer 200 RC
        </button>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ CLASSEMENTS
const LB_KINDS = [
  { id: 'fortune', label: 'Fortunes' },
  { id: 'gains', label: 'Gains' },
  { id: 'wins', label: 'Victoires' },
] as const;
const LB_GAMES: Array<{ id: string | null; label: string }> = [
  { id: null, label: 'Global' }, { id: 'roulette', label: 'Roulette' }, { id: 'blackjack', label: 'Blackjack' },
  { id: 'poker', label: 'Poker' }, { id: 'baccarat', label: 'Baccarat' }, { id: 'craps', label: 'Craps' }, { id: 'slots', label: 'Machines à sous' },
];

function LeaderboardView() {
  const [kind, setKind] = useState<'fortune' | 'gains' | 'wins'>('fortune');
  const [game, setGame] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; rows: LeaderRow[]; source: 'online' | 'local' } | null>(null);
  const onlineStatus = useOnlineStore((s) => s.status);
  const balance = useWallet((s) => s.balance);
  const profile = useProfile((s) => s.profile);
  const server = useProfile((s) => s.server);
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

  const valueLabel = game ? `Victoires · ${GAME_LABELS[game] ?? game}` : kind === 'fortune' ? 'Fortune (Royal Chips)' : kind === 'gains' ? 'Gains virtuels cumulés' : 'Victoires';
  const myXp = totalXp(profile, server);

  return (
    <div className="prog-view">
      <div className="prog-lb-controls">
        <div className="prog-chip-tabs" role="tablist" aria-label="Type de classement">
          {LB_KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id && !game} className={`prog-chipbtn${kind === k.id && !game ? ' is-active' : ''}`} onClick={() => { setGame(null); setKind(k.id); }}>
              {k.label}
            </button>
          ))}
        </div>
        <div className="prog-chip-tabs" role="tablist" aria-label="Jeu">
          {LB_GAMES.map((g) => (
            <button key={g.id ?? 'all'} type="button" role="tab" aria-selected={game === g.id} className={`prog-chipbtn${game === g.id ? ' is-active' : ''}`} onClick={() => setGame(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
      </div>
      <p className="prog-lb-source">
        {source === 'online' ? '🏆 Joueurs réels connectés au serveur' : '🎮 Classement local (vous et les rivaux du casino)'} · {valueLabel}
      </p>
      {loading ? (
        <p className="prog-empty">Chargement du classement…</p>
      ) : rows.length === 0 ? (
        <p className="prog-empty">Aucun joueur classé pour ce filtre.</p>
      ) : (
        <ol className="prog-lb">
          {rows.map((r, i) => {
            const lvl = r.id === 'me' ? totalLevel(profile, server) : r.level;
            return (
              <li key={`${r.id}-${i}`} className={`prog-lb__row${r.me ? ' is-me' : ''}${i < 3 ? ` is-top${i + 1}` : ''}`}>
                <span className="prog-lb__rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                <Avatar avatar={r.avatar} frame="classic" color={AVATAR_ACCENT[r.avatar] ?? '#e7b64a'} size={38} />
                <span className="prog-lb__who">
                  <strong>{r.name}{r.me ? ' (vous)' : ''}</strong>
                  <small>{r.title ?? titleLabel(profile.equipped.title)} · Niv. {lvl}{r.id === 'me' && myXp >= 0 ? '' : ''}</small>
                </span>
                <span className="prog-lb__value">{formatChips(r.value)} <small>{game || kind === 'wins' ? 'victoires' : 'RC'}</small></span>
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
  const profile = useProfile((s) => s.profile);
  const balance = useWallet((s) => s.balance);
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
          <strong>{m.name}</strong>
          <small>{m.description}</small>
          <div className="prog-xp__bar prog-mission__bar">
            <span style={{ width: `${Math.min(100, Math.round((prog / m.target) * 100))}%` }} />
          </div>
          <small>{Math.min(prog, m.target)} / {m.target} · +{m.reward} RC · +{m.xp} XP</small>
        </div>
        {claimed ? (
          <span className="prog-mission__done">✓ Réclamée</span>
        ) : (
          <button type="button" className={`btn prog-btn-sm ${done ? 'btn--gold' : 'btn--ghost'}`} disabled={!done || busy === m.id} onClick={() => void claim(m.id)}>
            {done ? (busy === m.id ? '…' : 'Réclamer') : 'En cours'}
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
          <h3>🎁 Récompense quotidienne</h3>
          <span className="prog-daily__streak">
            Série : {profile.daily.streak} jour{profile.daily.streak > 1 ? 's' : ''}
          </span>
        </div>
        <div className="prog-daily__days">
          {DAILY_REWARDS.map((r) => {
            const isNext = daily.nextDay === r.day && !daily.claimedToday;
            const passed = daily.claimedToday ? r.day <= daily.nextDay || daily.nextDay === 1 : r.day < daily.nextDay;
            const isDay7 = r.day === 7;
            return (
              <div key={r.day} className={`prog-day${isNext ? ' is-next' : ''}${passed && !isNext ? ' is-passed' : ''}${isDay7 ? ' is-jackpot' : ''}`}>
                <small>Jour {r.day}</small>
                <strong>{isDay7 ? '💎' : '🪙'} {r.rc}</strong>
                <small>RC</small>
              </div>
            );
          })}
        </div>
        <div className="prog-daily__actions">
          <button type="button" className="btn btn--gold" disabled={daily.claimedToday || busy === 'daily'} onClick={() => void claimDailyReward()}>
            {daily.claimedToday ? '✓ Récompense du jour réclamée' : busy === 'daily' ? '…' : `Réclamer ${daily.rc} RC (jour ${daily.nextDay})`}
          </button>
          <p className="prog-hint">
            {daily.claimedToday
              ? continuedTomorrow ? 'Revenez demain pour prolonger votre série.' : 'Revenez demain pour continuer votre série.'
              : 'Une récompense par jour, de plus en plus généreuse jusqu’au 7e jour (1 000 RC).'}
          </p>
        </div>
      </section>

      <section className="prog-section">
        <h3>📜 Missions journalières <small>· remises à zéro chaque jour</small></h3>
        <ul className="prog-missions">{DAILY_MISSIONS.map(renderMission)}</ul>
      </section>
      <section className="prog-section">
        <h3>🗓️ Missions hebdomadaires <small>· remises à zéro le lundi</small></h3>
        <ul className="prog-missions">{WEEKLY_MISSIONS.map(renderMission)}</ul>
      </section>
      <p className="prog-foot">Bonus de connexion quotidien : 50 RC offerts à la première visite de la journée, même sans réclamer. Solde : {formatChips(balance)} RC.</p>
    </div>
  );
}

// ------------------------------------------------------------------ SUCCÈS
function AchievementsView() {
  const profile = useProfile((s) => s.profile);
  const server = useProfile((s) => s.server);
  const balance = useWallet((s) => s.balance);
  const xp = totalXp(profile, server);
  const ctx = achievementContext(profile, balance, xp - profile.xp);
  const unlockedCount = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;

  return (
    <div className="prog-view">
      <section className="prog-ach-head">
        <div>
          <strong>{unlockedCount} / {ACHIEVEMENTS.length} succès débloqués</strong>
          <div className="prog-xp__bar"><span style={{ width: `${Math.round((unlockedCount / ACHIEVEMENTS.length) * 100)}%` }} /></div>
        </div>
        <small>Les badges s’affichent sur votre profil et pour les joueurs en ligne.</small>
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
                <strong>{a.name}</strong>
                <small>{a.description}</small>
                <div className="prog-xp__bar prog-ach__bar"><span style={{ width: `${Math.round((value / target) * 100)}%` }} /></div>
                <small>
                  {done ? `✓ Débloqué le ${new Date(unlockedAt).toLocaleDateString('fr-FR')}` : `${Math.min(value, target)} / ${target}`} · +{a.xp} XP{a.reward ? ` · +${a.reward} RC` : ''}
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
  const profile = useProfile((s) => s.profile);
  const balance = useWallet((s) => s.balance);
  const server = useProfile((s) => s.server);
  const [cat, setCat] = useState<string>('avatar');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const level = totalLevel(profile, server);

  const items = useMemo(() => {
    if (cat === 'title') {
      const extra = TITLES.filter((t) => t.unlock).map((t) => ({
        id: t.id, category: 'title' as const, name: t.label, value: t.id, price: 0,
        description: t.unlock?.kind === 'level' ? `Débloqué au niveau ${t.unlock.level}.` : 'Débloqué par un succès.',
      }));
      return [...SHOP_ITEMS.filter((i) => i.category === 'title'), ...extra];
    }
    return SHOP_ITEMS.filter((i) => i.category === cat);
  }, [cat]);

  const equippedId = equippedItemId(profile.equipped, cat) || (cat === 'title' ? profile.equipped.title : '');
  const unlockedTitles = titlesUnlockedBy(level, profile.achievements);

  const buy = async (id: string) => {
    setBusy(id);
    setError('');
    const res = await buyItemAction(id);
    if (!res.ok) setError(res.error ?? 'Achat impossible.');
    setBusy(null);
  };
  const equip = async (id: string) => {
    setBusy(id);
    setError('');
    const res = await equipItemAction(id);
    if (!res.ok) setError(res.error ?? 'Équipement impossible.');
    setBusy(null);
  };
  const unequipEmote = async () => {
    setBusy('emote-default');
    await equipItemAction('emote-default');
    setBusy(null);
  };

  return (
    <div className="prog-view">
      <div className="prog-chip-tabs prog-shop-cats" role="tablist" aria-label="Catégories boutique">
        {SHOP_CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`prog-chipbtn${cat === c.id ? ' is-active' : ''}`} onClick={() => { setCat(c.id); setError(''); }}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="prog-hint">Achats en Royal Chips uniquement (monnaie virtuelle offerte). Objets 100 % cosmétiques : aucun avantage de jeu.</p>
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
                <strong>{item.name}</strong>
                <small>{item.description}</small>
                {swatch && <small className="prog-shop-item__hex">{item.value}</small>}
              </div>
              <div className="prog-shop-item__actions">
                {owned ? (
                  <button type="button" className={`btn prog-btn-sm ${isEquipped ? 'btn--gold' : 'btn--ghost'}`} disabled={isEquipped || busy === item.id} onClick={() => void equip(item.id)}>
                    {isEquipped ? '✓ Équipé' : 'Équiper'}
                  </button>
                ) : lockedTitle ? (
                  <span className="prog-locked">{item.description}</span>
                ) : (
                  <button type="button" className="btn btn--gold prog-btn-sm" disabled={tooExpensive || busy === item.id} onClick={() => void buy(item.id)} title={tooExpensive ? 'Solde insuffisant' : undefined}>
                    {item.price === 0 ? 'Obtenir' : `${formatChips(item.price)} RC`}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {cat === 'emote' && equippedId !== 'emote-default' && equippedId !== '' && (
        <button type="button" className="btn btn--ghost prog-btn-sm" disabled={busy === 'emote-default'} onClick={() => void unequipEmote()}>
          Retirer les émotes personnalisées
        </button>
      )}
      <p className="prog-foot">Cadre équipé : {FRAME_LABEL[frameValue(profile.equipped.frame)] ?? 'Classique'} · Progression de la collection : {profile.inventory.length} objets.</p>
    </div>
  );
}
