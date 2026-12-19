import { useState } from 'react';
import { zoneName, type RoomZone } from '../../data/rooms';
import { useGameStore } from '../../game/store';
import { rc, statusLabel } from '../../net/onlineLogic';
import { useOnlineStore } from '../../net/onlineStore';
import { AvatarBadge, AVATAR_EMOJI, AVATAR_LIST, ChatBox, GAME_LABEL, LEVEL_LABEL, OnlineHeader } from './parts';

const ROOM_LABEL: Record<string, string> = {
  hall: 'Hall', slots: 'Salle des machines', blackjack: 'Blackjack', poker: 'Poker', roulette: 'Roulette',
  craps: 'Craps', tournaments: 'Tournois', vip: 'Salon VIP', bar: 'Bar', social: 'Salon social', corridor: 'Avenue Royale',
};
const GAMES = ['roulette', 'blackjack', 'baccarat', 'craps', 'poker'] as const;

function LoginCard() {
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
        <p className="online-eyebrow">Multijoueur</p>
        <h2 className="online-title">Mode solo actif</h2>
        <p className="online-text">
          Ce build n’est pas relié à un serveur multijoueur (<code>VITE_SERVER_URL</code> non défini). Le casino fonctionne
          exactement comme avant, en solo : les 10 salles, les jeux, les défis et le portefeuille local restent disponibles.
        </p>
        <p className="online-muted">Indicateur : {statusLabel('solo', 0, false)}</p>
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
      <p className="online-eyebrow">Comptes en ligne</p>
      <h2 className="online-title">Entrer dans le casino en ligne</h2>
      <p className="online-text">
        Choisissez un pseudo et un avatar. Aucun mot de passe : le serveur crée un jeton de session, conservé dans ce
        navigateur pour vous reconnecter automatiquement. Solde de départ : 10 000 Royal Chips (serveur autoritaire).
      </p>
      <label className="online-field">
        <span>Pseudo</span>
        <input
          className="online-input"
          value={pseudo}
          maxLength={16}
          placeholder="2 à 16 lettres, chiffres, . _ -"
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
            <button key={a} type="button" className={`online-avatar-btn${avatar === a ? ' online-avatar-btn--on' : ''}`} onClick={() => setAvatar(a)} aria-label={`Avatar ${a}`} aria-pressed={avatar === a}>
              <AvatarBadge avatar={a} size={38} />
              <small>{AVATAR_EMOJI[a]}</small>
            </button>
          ))}
        </div>
      </div>
      {authError && <p className="online-error" role="alert">{authError}</p>}
      <div className="online-actions">
        <button type="button" className="btn btn--gold" disabled={busy || pseudo.trim().length < 2} onClick={() => void submit()}>
          {busy || status === 'connecting' ? 'Connexion…' : 'Créer mon compte / Se connecter'}
        </button>
      </div>
      <p className="online-muted">
        État : {statusLabel(status, 0, configured)} — si le serveur est absent, le jeu continue en solo.
      </p>
    </div>
  );
}

function SlotsPanel() {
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
      <h3 className="online-h3">Machines à sous en ligne</h3>
      <p className="online-muted">Gains, mises et cagnotte partagée calculés par le serveur. Les gains des autres joueurs sont annoncés à tous.</p>
      <div className="online-row">
        <label className="online-field online-field--inline">
          <span>Machine</span>
          <select className="online-input" value={machine} onChange={(e) => setMachine(e.target.value)}>
            {machineList.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="online-field online-field--inline">
          <span>Mise (10 à 500, multiple de 10)</span>
          <input className="online-input online-input--num" type="number" min={10} max={500} step={10} value={bet} onChange={(e) => setBet(Math.max(10, Math.min(500, Math.round((Number(e.target.value) || 10) / 10) * 10)))} />
        </label>
      </div>
      <p className="online-jackpot">Cagnotte partagée : <strong>{rc(jackpot)}</strong></p>
      <div className="online-actions">
        <button type="button" className="btn btn--gold" disabled={busy} onClick={() => void doSpin()}>
          {busy ? 'Tirage…' : `Lancer (${rc(bet)})`}
        </button>
      </div>
      {lastWin && (
        <p className="online-win">
          Dernier gain : {lastWin.player.pseudo} — {rc(lastWin.win)} {lastWin.jackpot ? '🎉 jackpot' : ''} ({lastWin.reels.join(' · ')})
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
  const [shareTable, setShareTable] = useState<string | null>(null);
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
      setShareTable(res.tableId ?? null);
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
        {statusLabel(status, lobby.online, true)} · Salon : {zoneName(room as RoomZone) || ROOM_LABEL[room] || room}
        <button type="button" className="online-link" onClick={logout}>Se déconnecter</button>
      </p>
      {shareCode && (
        <div className="online-share" role="status">
          <span>Table privée créée. Code d’invitation à partager :</span>
          <strong className="online-share__code">{shareCode}</strong>
          <button type="button" className="btn btn--ghost btn--compact" onClick={() => void navigator.clipboard?.writeText(shareCode)}>Copier</button>
          <button type="button" className="btn btn--gold btn--compact" onClick={() => { setShareCode(null); goOnline(); }}>
            Voir la table {shareTable ? '' : ''}
          </button>
        </div>
      )}
      <div className="online-grid">
        <section className="online-panel">
          <h3 className="online-h3">Joueurs dans la salle ({presence.length})</h3>
          {presence.length === 0 && <p className="online-muted">Personne d’autre ici pour l’instant. Les avatars des autres joueurs apparaissent en 3D dans la salle.</p>}
          <ul className="online-list">
            {presence.map((p) => (
              <li key={p.socketId}>
                <AvatarBadge avatar={p.avatar} size={26} />
                <span>{p.name}</span>
                {p.bot && <span className="online-seat__tag">{p.level ? LEVEL_LABEL[p.level] ?? p.level : 'bot'}</span>}
              </li>
            ))}
          </ul>
          <h3 className="online-h3">En ligne ({lobby.online})</h3>
          <ul className="online-list online-list--scroll">
            {lobby.onlineList.map((u) => (
              <li key={u.id}>
                <AvatarBadge avatar={u.avatar} size={24} />
                <span style={u.color ? { color: u.color } : undefined}>{u.pseudo}</span>
                {u.title && <small className="online-muted" title="Titre équipé">· {u.title}</small>}
                {typeof u.badges === 'number' && u.badges > 0 && <small className="online-muted" title="Succès débloqués">🎖️ {u.badges}</small>}
                <small className="online-muted">{ROOM_LABEL[u.room] ?? u.room}</small>
              </li>
            ))}
          </ul>
        </section>

        <section className="online-panel">
          <h3 className="online-h3">Partie rapide</h3>
          <p className="online-muted">Le serveur vous place à une table publique avec de vrais joueurs, puis complète avec des bots si besoin.</p>
          <div className="online-quick">
            {GAMES.filter((g) => g !== 'poker').map((g) => (
              <button key={g} type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick(g)}>
                {GAME_LABEL[g]}
              </button>
            ))}
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick('poker', 'cash')}>Poker cash</button>
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doQuick('poker', 'sng')}>Poker Sit &amp; Go</button>
          </div>

          <h3 className="online-h3">Créer une table</h3>
          <div className="online-form">
            <label className="online-field online-field--inline">
              <span>Jeu</span>
              <select className="online-input" value={form.game} onChange={(e) => setForm({ ...form, game: e.target.value })}>
                {GAMES.map((g) => (
                  <option key={g} value={g}>{GAME_LABEL[g]}</option>
                ))}
              </select>
            </label>
            {form.game === 'poker' && (
              <label className="online-field online-field--inline">
                <span>Mode</span>
                <select className="online-input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                  <option value="cash">Cash game</option>
                  <option value="sng">Sit &amp; Go</option>
                </select>
              </label>
            )}
            <label className="online-field online-field--inline">
              <span>Nom</span>
              <input className="online-input" value={form.name} maxLength={40} placeholder="Ma table" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="online-field online-field--inline">
              <span>Mise min.</span>
              <input className="online-input online-input--num" type="number" min={1} max={10000} value={form.minBet} onChange={(e) => setForm({ ...form, minBet: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })} />
            </label>
            <label className="online-field online-field--inline">
              <span>Mise max.</span>
              <input className="online-input online-input--num" type="number" min={form.minBet} max={100000} value={form.maxBet} onChange={(e) => setForm({ ...form, maxBet: Math.max(form.minBet, Math.trunc(Number(e.target.value) || form.minBet)) })} />
            </label>
            <label className="online-field online-field--inline">
              <span>Bots de complément</span>
              <input className="online-input online-input--num" type="number" min={0} max={5} value={form.bots} onChange={(e) => setForm({ ...form, bots: Math.max(0, Math.min(5, Math.trunc(Number(e.target.value) || 0))) })} />
            </label>
            <label className="online-check">
              <input type="checkbox" checked={form.isPrivate} onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })} />
              <span>Table privée (code d’invitation)</span>
            </label>
            <button type="button" className="btn btn--gold btn--compact" disabled={busy} onClick={() => void doCreate()}>Créer et m’asseoir</button>
          </div>

          <h3 className="online-h3">Rejoindre par code</h3>
          <div className="online-row">
            <input className="online-input online-input--code" value={code} maxLength={6} placeholder="CODE" onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="button" className="btn btn--ghost btn--compact" disabled={busy || code.trim().length !== 6} onClick={() => void doJoin({ code: code.trim() })}>Rejoindre</button>
          </div>

          <h3 className="online-h3">Tables publiques ({lobby.tables.filter((t) => !t.isPrivate).length})</h3>
          {lobby.tables.filter((t) => !t.isPrivate).length === 0 && <p className="online-muted">Aucune table publique ouverte. Lancez une partie rapide pour en créer une.</p>}
          <ul className="online-list online-list--scroll">
            {lobby.tables.map((t) => (
              <li key={t.id} className="online-table-row">
                <span>
                  <strong>{t.name}</strong>
                  <small className="online-muted">
                    {' '}{GAME_LABEL[t.game] ?? t.game}{t.mode ? (t.mode === 'sng' ? ' · Sit & Go' : ' · Cash') : ''} · {t.players}/{t.maxSeats} joueurs{t.humans > 0 ? ` (${t.humans} humain${t.humans > 1 ? 's' : ''})` : ''}
                    {t.game === 'poker' ? ` · blinds ${t.bigBlind} RC` : ` · ${t.minBet}–${t.maxBet} RC`}
                  </small>
                </span>
                {t.isPrivate ? (
                  <span className="online-seat__tag">privée</span>
                ) : (
                  <button type="button" className="btn btn--ghost btn--compact" disabled={busy} onClick={() => void doJoin({ tableId: t.id })}>Rejoindre</button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="online-panel">
          <ChatBox title={`Chat — ${ROOM_LABEL[room] ?? room}`} messages={roomChat} onSend={sendRoomChat} meId={profile?.id} />
          <SlotsPanel />
        </section>
      </div>
    </div>
  );
}

export default function OnlineLobby() {
  const profile = useOnlineStore((s) => s.profile);
  const close = () => useGameStore.getState().closePanel();
  return (
    <div className="modal online-modal" role="dialog" aria-modal="true" aria-label="Salon multijoueur">
      <div className="modal__card online-modal__card">
        <button type="button" className="online-close" onClick={close} aria-label="Fermer le salon">✕</button>
        {profile ? <Dashboard /> : <LoginCard />}
      </div>
    </div>
  );
}
