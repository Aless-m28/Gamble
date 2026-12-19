import { useState } from 'react';
import { zoneName, type RoomZone } from '../../data/rooms';
import { useGameStore } from '../../game/store';
import { rc, statusLabel } from '../../net/onlineLogic';
import { useOnlineStore } from '../../net/onlineStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, AVATAR_EMOJI, AVATAR_LIST, ChatBox, gameLabel, levelLabel, OnlineHeader } from './parts';

const ROOM_LABEL: Record<string, string> = {
  hall: 'Hall', slots: 'Salle des machines', blackjack: 'Blackjack', poker: 'Poker', roulette: 'Roulette',
  craps: 'Craps', tournaments: 'Tournois', vip: 'Salon VIP', bar: 'Bar', social: 'Salon social', corridor: 'Avenue Royale',
};
function roomLabel(lang: Lang, room: string): string {
  switch (room) {
    case 'slots': return L(lang, 'Salle des machines', 'Slots room');
    case 'tournaments': return L(lang, 'Tournois', 'Tournaments');
    case 'vip': return L(lang, 'Salon VIP', 'VIP lounge');
    case 'social': return L(lang, 'Salon social', 'Social lounge');
    case 'corridor': return L(lang, 'Avenue Royale', 'Royal Avenue');
    default: return msg(lang, ROOM_LABEL[room] ?? room);
  }
}
function statusText(lang: Lang, status: Parameters<typeof statusLabel>[0], online: number, configured: boolean): string {
  const raw = statusLabel(status, online, configured);
  if (lang !== 'en') return raw;
  return raw
    .replace(/^Hors ligne · solo$/, 'Offline · solo')
    .replace(/^En ligne · (\d+) joueurs?$/, (_, n) => `Online · ${n} player${Number(n) > 1 ? 's' : ''}`)
    .replace(/^Connexion…$/, 'Connecting…')
    .replace(/^Serveur injoignable · solo$/, 'Server unreachable · solo');
}
const GAMES = ['roulette', 'blackjack', 'baccarat', 'craps', 'poker'] as const;

function LoginCard() {
  const lang = usePolish((s) => s.lang);
  const configured = useOnlineStore((s) => s.configured);
  const status = useOnlineStore((s) => s.status);
  const authError = useOnlineStore((s) => s.authError);
  const connect = useOnlineStore((s) => s.connect);
  const [pseudo, setPseudo] = useState('');
  const [avatar, setAvatar] = useState('fox');
  const [busy, setBusy] = useState(false);

  if (!configured) {
    return (
      <div className="online-login">
        <p className="online-eyebrow">{L(lang, 'Multijoueur', 'Multiplayer')}</p>
        <h2 className="online-title">{L(lang, 'Mode solo actif', 'Solo mode active')}</h2>
        <p className="online-text">
          {L(lang, 'Ce build n’est pas relié à un serveur multijoueur (', 'This build is not connected to a multiplayer server (')}<code>VITE_SERVER_URL</code>{L(lang, ' non défini). Le casino fonctionne exactement comme avant, en solo : les 12 salles, les jeux, les défis et le portefeuille local restent disponibles.', ' is not set). The casino works exactly as before, solo: all 12 rooms, games, challenges and your local wallet remain available.')}
        </p>
        <p className="online-muted">{L(lang, 'Indicateur :', 'Indicator:')} {statusText(lang, 'solo', 0, false)}</p>
      </div>
    );
  }

  const submit = async () => {
    setBusy(true);
    await connect(pseudo, avatar);
    setBusy(false);
  };

  return (
    <div className="online-login">
      <p className="online-eyebrow">{L(lang, 'Comptes en ligne', 'Online accounts')}</p>
      <h2 className="online-title">{L(lang, 'Entrer dans le casino en ligne', 'Enter the online casino')}</h2>
      <p className="online-text">
        {L(lang, 'Choisissez un pseudo et un avatar. Aucun mot de passe : le serveur crée un jeton de session, conservé dans ce navigateur pour vous reconnecter automatiquement. Solde de départ : 10 000 Royal Chips (serveur autoritaire).', 'Pick a nickname and an avatar. No password: the server creates a session token stored in this browser so you reconnect automatically. Starting balance: 10,000 Royal Chips (server-authoritative).')}
      </p>
      <label className="online-field">
        <span>{L(lang, 'Pseudo', 'Nickname')}</span>
        <input
          className="online-input"
          value={pseudo}
          maxLength={16}
          placeholder={L(lang, '2 à 16 lettres, chiffres, . _ -', '2–16 letters, digits, . _ -')}
          onChange={(e) => setPseudo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && pseudo.trim().length >= 2) void submit();
            e.stopPropagation();
          }}
        />
      </label>
      <div className="online-field">
        <span>Avatar</span>
        <div className="online-avatars">
          {AVATAR_LIST.map((a) => (
            <button key={a} type="button" className={`online-avatar-btn${avatar === a ? ' online-avatar-btn--on' : ''}`} onClick={() => setAvatar(a)} aria-label={L(lang, `Avatar ${a}`, `Avatar ${a}`)} aria-pressed={avatar === a}>
              <AvatarBadge avatar={a} size={38} />
              <small>{AVATAR_EMOJI[a]}</small>
            </button>
          ))}
        </div>
      </div>
      {authError && <p className="online-error" role="alert">{msg(lang, authError)}</p>}
      <div className="online-actions">
        <button type="button" className="btn btn--gold" disabled={busy || pseudo.trim().length < 2} onClick={() => void submit()}>
          {busy || status === 'connecting' ? L(lang, 'Connexion…', 'Connecting…') : L(lang, 'Créer mon compte / Se connecter', 'Create account / Sign in')}
        </button>
      </div>
      <p className="online-muted">
        {L(lang, 'État :', 'Status:')} {statusText(lang, status, 0, configured)} — {L(lang, 'si le serveur est absent, le jeu continue en solo.', 'if the server is down, the game continues solo.')}
      </p>
    </div>
  );
}

function SlotsPanel() {
  const lang = usePolish((s) => s.lang);
  const slots = useOnlineStore((s) => s.slots);
  const spin = useOnlineStore((s) => s.spin);
  const lastWin = useOnlineStore((s) => s.lastSlotWin);
  const [machine, setMachine] = useState('classic-slots');
  const [bet, setBet] = useState(10);
  const [busy, setBusy] = useState(false);
  const machineList = slots?.machines ?? ['classic-slots', 'diamond-slots', 'royal-slots'];
  const jackpot = slots?.jackpots[machine] ?? 0;
  const doSpin = async () => {
    setBusy(true);
    await spin(machine, bet);
    setBusy(false);
  };
  return (
    <div className="online-panel">
      <h3 className="online-h3">{L(lang, 'Machines à sous en ligne', 'Online slots')}</h3>
      <p className="online-muted">{L(lang, 'Gains, mises et cagnotte partagée calculés par le serveur. Les gains des autres joueurs sont annoncés à tous.', 'Wins, bets and the shared jackpot are calculated by the server. Other players’ wins are announced to everyone.')}</p>
      <div className="online-row">
        <label className="online-field online-field--inline">
          <span>{L(lang, 'Machine', 'Machine')}</span>
          <select className="online-input" value={machine} onChange={(e) => setMachine(e.target.value)}>
            {machineList.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="online-field online-field--inline">
          <span>{L(lang, 'Mise (10 à 500, multiple de 10)', 'Bet (10 to 500, multiple of 10)')}</span>
          <input className="online-input online-input--num" type="number" min={10} max={500} step={10} value={bet} onChange={(e) => setBet(Math.max(10, Math.min(500, Math.round((Number(e.target.value) || 10) / 10) * 10)))} />
        </label>
      </div>
      <p className="online-jackpot">{L(lang, 'Cagnotte partagée :', 'Shared jackpot:')} <strong>{rc(jackpot)}</strong></p>
      <div className="online-actions">
        <button type="button" className="btn btn--gold" disabled={busy} onClick={() => void doSpin()}>
          {busy ? L(lang, 'Tirage…', 'Spinning…') : L(lang, `Lancer (${rc(bet)})`, `Spin (${rc(bet)})`)}
        </button>
      </div>
      {lastWin && (
        <p className="online-win">
          {L(lang, 'Dernier gain :', 'Latest win:')} {lastWin.player.pseudo} — {rc(lastWin.win)} {lastWin.jackpot ? '🎉 jackpot' : ''} ({lastWin.reels.join(' · ')})
        </p>
      )}
      {slots && (
        <div className="online-jackpots">
          {machineList.slice(0, 5).map((m) => (
            <span key={m} className="online-jackpots__item">
              {m} : {rc(slots.jackpots[m] ?? 0)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Dashboard() {
  const lang = usePolish((s) => s.lang);
  const profile = useOnlineStore((s) => s.profile);
  const status = useOnlineStore((s) => s.status);
  const room = useOnlineStore((s) => s.room);
  const lobby = useOnlineStore((s) => s.lobby);
  const presence = useOnlineStore((s) => s.presence);
  const roomChat = useOnlineStore((s) => s.roomChat);
  const sendRoomChat = useOnlineStore((s) => s.sendRoomChat);
  const logout = useOnlineStore((s) => s.logout);
  const createTable = useOnlineStore((s) => s.createTable);
  const joinTable = useOnlineStore((s) => s.joinTable);
  const quickMatch = useOnlineStore((s) => s.quickMatch);
  const [code, setCode] = useState('');
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [form, setForm] = useState({ game: 'roulette', name: '', minBet: 10, maxBet: 500, isPrivate: false, bots: 2, mode: 'cash' });
  const [busy, setBusy] = useState(false);

  const goOnline = () => {
    const game = useGameStore.getState();
    if (game.screen === 'menu') {
      game.enterGame();
      game.closePanel();
    }
  };
  const closeLobby = () => {
    // Si le joueur est déjà assis à une table, la fermeture du salon le ramène au jeu.
    if (useOnlineStore.getState().tableId) goOnline();
    else useGameStore.getState().closePanel();
  };

  const doQuick = async (game: string, mode?: string) => {
    if (busy) return;
    setBusy(true);
    const res = await quickMatch(game, mode);
    setBusy(false);
    if (res.ok) goOnline();
  };
  const doJoin = async (opts: { tableId?: string; code?: string }) => {
    if (busy) return;
    setBusy(true);
    const res = await joinTable(opts);
    setBusy(false);
    if (res.ok) {
      setShareCode(null);
      goOnline();
    }
  };
  const doCreate = async () => {
    if (busy) return;
    setBusy(true);
    const res = await createTable(form);
    setBusy(false);
    if (!res.ok) return;
    if (form.isPrivate && res.code) {
      setShareCode(res.code);
    } else {
      setShareCode(null);
      goOnline();
    }
  };

  return (
    <div className="online-lobby">
      <OnlineHeader profile={profile} onClose={closeLobby} />
      <p className="online-statusline">
        <span className={`online-bar__dot${status === 'online' ? ' online-bar__dot--on' : ''}`} aria-hidden="true" />
        {statusText(lang, status, lobby.online, true)} · {L(lang, 'Salon :', 'Room:')} {roomLabel(lang, room) || msg(lang, zoneName(room as RoomZone)) || room}
        <button type="button" className="online-link" onClick={logout}>{L(lang, 'Se déconnecter', 'Sign out')}</button>
      </p>
      {shareCode && (
        <div className="online-share" role="status">
          <span>{L(lang, 'Table privée créée. Code d’invitation à partager :', 'Private table created. Invite code to share:')}</span>
          <strong className="online-share__code">{shareCode}</strong>
          <button type="button" className="btn btn--ghost btn--compact" onClick={() => void navigator.clipboard?.writeText(shareCode)}>{L(lang, 'Copier', 'Copy')}</button>
          <button type="button" className="btn btn--gold btn--compact" onClick={() => { setShareCode(null); goOnline(); }}>
            {L(lang, 'Voir la table', 'View table')}
          </button>
        </div>
      )}
      <div className="online-grid">
        <section className="online-panel">
          <h3 className="online-h3">{L(lang, 'Joueurs dans la salle', 'Players in the room')} ({presence.length})</h3>
          {presence.length === 0 && <p className="online-muted">{L(lang, 'Personne d’autre ici pour l’instant. Les avatars des autres joueurs apparaissent en 3D dans la salle.', 'Nobody else here right now. Other players’ avatars appear in 3D in the room.')}</p>}
          <ul className="online-list">
            {presence.map((p) => (
              <li key={p.socketId}>
                <AvatarBadge avatar={p.avatar} size={26} />
                <span>{p.name}</span>
                {p.bot && <span className="online-seat__tag">{p.level ? levelLabel(lang, p.level) : 'bot'}</span>}
              </li>
            ))}
          </ul>
          <h3 className="online-h3">{L(lang, 'En ligne', 'Online')} ({lobby.online})</h3>
          <ul className="online-list online-list--scroll">
            {lobby.onlineList.map((u) => (
              <li key={u.id}>
                <AvatarBadge avatar={u.avatar} size={24} />
                <span style={u.color ? { color: u.color } : undefined}>{u.pseudo}</span>
                {u.title && <small className="online-muted" title={L(lang, 'Titre équipé', 'Equipped title')}>· {u.title}</small>}
                {typeof u.badges === 'number' && u.badges > 0 && <small className="online-muted" title={L(lang, 'Succès débloqués', 'Unlocked achievements')}>🎖️ {u.badges}</small>}
                <small className="online-muted">{roomLabel(lang, u.room)}</small>
              </li>
            ))}
          </ul>
        </section>

        <section className="online-panel">
          <h3 className="online-h3">{L(lang, 'Partie rapide', 'Quick match')}</h3>
          <p className="online-muted">{L(lang, 'Le serveur vous place à une table publique avec de vrais joueurs, puis complète avec des bots si besoin.', 'The server seats you at a public table with real players, then fills empty seats with bots if needed.')}</p>
          <div className="online-quick">
            {GAMES.filter((g) => g !== 'poker').map((g) => (
              <button key={g} type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick(g)}>
                {gameLabel(lang, g)}
              </button>
            ))}
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick('poker', 'cash')}>{L(lang, 'Poker cash', 'Cash poker')}</button>
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick('poker', 'sng')}>Poker Sit &amp; Go</button>
          </div>

          <h3 className="online-h3">{L(lang, 'Créer une table', 'Create a table')}</h3>
          <div className="online-form">
            <label className="online-field online-field--inline">
              <span>{L(lang, 'Jeu', 'Game')}</span>
              <select className="online-input" value={form.game} onChange={(e) => setForm({ ...form, game: e.target.value })}>
                {GAMES.map((g) => (
                  <option key={g} value={g}>{gameLabel(lang, g)}</option>
                ))}
              </select>
            </label>
            {form.game === 'poker' && (
              <label className="online-field online-field--inline">
                <span>{L(lang, 'Mode', 'Mode')}</span>
                <select className="online-input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                  <option value="cash">Cash game</option>
                  <option value="sng">Sit &amp; Go</option>
                </select>
              </label>
            )}
            <label className="online-field online-field--inline">
              <span>{L(lang, 'Nom', 'Name')}</span>
              <input className="online-input" value={form.name} maxLength={40} placeholder={L(lang, 'Ma table', 'My table')} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="online-field online-field--inline">
              <span>{L(lang, 'Mise min.', 'Min bet')}</span>
              <input className="online-input online-input--num" type="number" min={1} max={10000} value={form.minBet} onChange={(e) => setForm({ ...form, minBet: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })} />
            </label>
            <label className="online-field online-field--inline">
              <span>{L(lang, 'Mise max.', 'Max bet')}</span>
              <input className="online-input online-input--num" type="number" min={form.minBet} max={100000} value={form.maxBet} onChange={(e) => setForm({ ...form, maxBet: Math.max(form.minBet, Math.trunc(Number(e.target.value) || form.minBet)) })} />
            </label>
            <label className="online-field online-field--inline">
              <span>{L(lang, 'Bots de complément', 'Fill-in bots')}</span>
              <input className="online-input online-input--num" type="number" min={0} max={5} value={form.bots} onChange={(e) => setForm({ ...form, bots: Math.max(0, Math.min(5, Math.trunc(Number(e.target.value) || 0))) })} />
            </label>
            <label className="online-check">
              <input type="checkbox" checked={form.isPrivate} onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })} />
              <span>{L(lang, 'Table privée (code d’invitation)', 'Private table (invite code)')}</span>
            </label>
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doCreate()}>{L(lang, 'Créer et m’asseoir', 'Create and sit down')}</button>
          </div>

          <h3 className="online-h3">{L(lang, 'Rejoindre par code', 'Join by code')}</h3>
          <div className="online-row">
            <input className="online-input online-input--code" value={code} maxLength={6} placeholder={L(lang, 'CODE', 'CODE')} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="button" className="btn btn--ghost btn--compact" disabled={busy || code.trim().length !== 6} onClick={() => void doJoin({ code: code.trim() })}>{L(lang, 'Rejoindre', 'Join')}</button>
          </div>

          <h3 className="online-h3">{L(lang, 'Tables publiques', 'Public tables')} ({lobby.tables.filter((t) => !t.isPrivate).length})</h3>
          {lobby.tables.filter((t) => !t.isPrivate).length === 0 && <p className="online-muted">{L(lang, 'Aucune table publique ouverte. Lancez une partie rapide pour en créer une.', 'No public table open. Start a quick match to create one.')}</p>}
          <ul className="online-list online-list--scroll">
            {lobby.tables.map((t) => (
              <li key={t.id} className="online-table-row">
                <span>
                  <strong>{t.name}</strong>
                  <small className="online-muted">
                    {' '}{gameLabel(lang, t.game)}{t.mode ? (t.mode === 'sng' ? ' · Sit & Go' : ' · Cash') : ''} · {t.players}/{t.maxSeats} {L(lang, 'joueurs', 'players')}{t.humans > 0 ? L(lang, ` (${t.humans} humain${t.humans > 1 ? 's' : ''})`, ` (${t.humans} human${t.humans > 1 ? 's' : ''})`) : ''}
                    {t.game === 'poker' ? ` · blinds ${t.bigBlind} RC` : ` · ${t.minBet}–${t.maxBet} RC`}
                  </small>
                </span>
                {t.isPrivate ? (
                  <span className="online-seat__tag">{L(lang, 'privée', 'private')}</span>
                ) : (
                  <button type="button" className="btn btn--ghost btn--compact" disabled={busy} onClick={() => void doJoin({ tableId: t.id })}>{L(lang, 'Rejoindre', 'Join')}</button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="online-panel">
          <ChatBox title={L(lang, `Chat — ${roomLabel(lang, room)}`, `Chat — ${roomLabel(lang, room)}`)} messages={roomChat} onSend={sendRoomChat} meId={profile?.id} />
          <SlotsPanel />
        </section>
      </div>
    </div>
  );
}

export default function OnlineLobby() {
  const lang = usePolish((s) => s.lang);
  const profile = useOnlineStore((s) => s.profile);
  const close = () => useGameStore.getState().closePanel();
  return (
    <div className="modal online-modal" role="dialog" aria-modal="true" aria-label={L(lang, 'Salon multijoueur', 'Multiplayer lobby')}>
      <div className="modal__card online-modal__card">
        <button type="button" className="online-close" onClick={close} aria-label={L(lang, 'Fermer le salon', 'Close lobby')}>✕</button>
        {profile ? <Dashboard /> : <LoginCard />}
      </div>
    </div>
  );
}
