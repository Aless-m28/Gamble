import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audio } from '../../audio';
import { useWallet } from '../../economy/walletStore';
import { useProfile } from '../../progression/profileStore';
import {
  BOARD_GAME_OPTIONS, BOARD_ROOM_OPTIONS, EMOTE_WHEEL, QUICK_REACTIONS, REPLAY_SPEEDS, SLASH_COMMANDS,
  friendCodeFor, isReplayCode, meta3DLook, nextStepIndex, presenceLabel, replayCode, stepAt, stepDurationMs,
  type BoardRange, type ReplayGame, type ReplayRecord, type TableInvite,
} from '../../games/social/social';
import { useSocial } from '../../games/social/socialStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

type Tab = 'friends' | 'invites' | 'chat' | 'spectators' | 'boards' | 'replay' | 'stage';
const TABS: Array<{ id: Tab; icon: string; fr: string; en: string }> = [
  { id: 'friends', icon: '👥', fr: 'Amis', en: 'Friends' },
  { id: 'invites', icon: '✉️', fr: 'Invitations', en: 'Invites' },
  { id: 'chat', icon: '💬', fr: 'Chat & émotes', en: 'Chat & emotes' },
  { id: 'spectators', icon: '👁️', fr: 'Spectateurs', en: 'Spectators' },
  { id: 'boards', icon: '🏆', fr: 'Classements', en: 'Leaderboards' },
  { id: 'replay', icon: '🎬', fr: 'Replay', en: 'Replays' },
  { id: 'stage', icon: '✨', fr: 'Objets 3D', en: '3D items' },
];
function roomOptionLabel(lang: Lang, value: string): string {
  if (value === 'toutes') return L(lang, 'Toutes', 'All');
  return msg(lang, value);
}
function gameOptionLabel(lang: Lang, value: string): string {
  if (value === 'tous') return L(lang, 'Tous', 'All');
  return msg(lang, value);
}

function fmtTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Mini scène Three.js réelle : tapis (feutrine), personnage, bulle d'émote et effet lié au joueur. */
function Meta3DStage({ felt, effect, emote, name }: { felt: string; effect: string; emote: string; name: string }) {
  const lang = usePolish((s) => s.lang);
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(el.clientWidth || 460, 230, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '230px';
    el.innerHTML = '';
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(38, (el.clientWidth || 460) / 230, 0.1, 30);
    cam.position.set(0, 2.3, 5.2);
    cam.lookAt(0, 0.5, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.PointLight(0xfff0c8, 40, 20); key.position.set(3, 5, 4); scene.add(key);
    const rim = new THREE.PointLight(new THREE.Color(felt), 24, 16); rim.position.set(-3, 2, -2); scene.add(rim);
    // Tapis de table (couleur du cosmétique équipé)
    const rimDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 0.18, 40), new THREE.MeshStandardMaterial({ color: 0x3a2a14, metalness: 0.4, roughness: 0.4 }));
    rimDisc.position.y = -0.1; scene.add(rimDisc);
    const feltDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.02, 2.02, 0.12, 40), new THREE.MeshStandardMaterial({ color: new THREE.Color(felt), roughness: 0.95 }));
    feltDisc.position.y = 0.02; scene.add(feltDisc);
    // Personnage
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 6, 14), new THREE.MeshStandardMaterial({ color: 0xc98a54, roughness: 0.6 }));
    body.position.set(0, 0.85, 0); scene.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 18), new THREE.MeshStandardMaterial({ color: 0xffd7a8, roughness: 0.5 }));
    head.position.set(0, 1.72, 0); scene.add(head);
    // Effet lié au joueur (halo coloré / tempête)
    if (effect !== 'none') {
      const color = effect === 'kraken' ? 0x4fc3ff : effect === 'tempest' ? 0x9fd0ff : effect === 'royal' ? 0xffd45e : 0xe7b64a;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 40), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }));
      halo.rotation.x = Math.PI / 2; halo.position.y = 0.25; scene.add(halo);
      for (let i = 0; i < 9; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1 }));
        const a = (i / 9) * Math.PI * 2;
        p.position.set(Math.cos(a) * 1.1, 0.5 + (i % 3) * 0.45, Math.sin(a) * 1.1);
        p.userData.spin = a;
        scene.add(p);
      }
    }
    // Bulle d'émote au-dessus du personnage (texture canvas)
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = 'rgba(20,16,30,0.92)'; ctx.beginPath(); ctx.roundRect(8, 8, 112, 92, 22); ctx.fill();
    ctx.beginPath(); ctx.moveTo(52, 98); ctx.lineTo(64, 120); ctx.lineTo(76, 98); ctx.fill();
    ctx.strokeStyle = '#ffd45e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = '58px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(emote, 64, 56);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    bubble.scale.set(0.95, 0.95, 1); bubble.position.set(0.15, 2.65, 0); scene.add(bubble);
    // Texte du pseudo en sprite
    const nc = document.createElement('canvas'); nc.width = 256; nc.height = 64;
    const nctx = nc.getContext('2d')!; nctx.fillStyle = 'rgba(0,0,0,0.55)'; nctx.beginPath(); nctx.roundRect(10, 12, 236, 40, 16); nctx.fill();
    nctx.fillStyle = '#ffe6a8'; nctx.font = 'bold 24px sans-serif'; nctx.textAlign = 'center'; nctx.textBaseline = 'middle'; nctx.fillText(name.slice(0, 16), 128, 33);
    const ntex = new THREE.CanvasTexture(nc); ntex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: ntex, transparent: true }));
    label.scale.set(1.9, 0.48, 1); label.position.set(0, 2.12, 0.35); scene.add(label);

    const clock = new THREE.Clock();
    let raf = 0; let disposed = false;
    const loop = () => {
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      body.position.y = 0.85 + Math.sin(t * 1.6) * 0.04;
      head.position.y = 1.72 + Math.sin(t * 1.6) * 0.04;
      bubble.position.y = 2.65 + Math.sin(t * 2.1) * 0.07;
      scene.traverse((o) => {
        if (o.userData.spin !== undefined) {
          const a = o.userData.spin + t * 0.9;
          o.position.x = Math.cos(a) * 1.15;
          o.position.y = 0.55 + ((o.position.y + t * 0.25) % 1.35);
          o.position.z = Math.sin(a) * 1.15;
        }
      });
      renderer.render(scene, cam);
    };
    loop();
    return () => { disposed = true; cancelAnimationFrame(raf); renderer.dispose(); el.innerHTML = ''; };
  }, [felt, effect, emote, name]);
  return <div className="social-stage" ref={host} role="img" aria-label={L(lang, `Scène 3D : tapis ${felt}, émote ${emote}, effet ${effect}`, `3D stage: felt ${felt}, emote ${emote}, effect ${effect}`)} />;
}

export default function SocialHub({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const s = useSocial();
  const profile = useProfile((p) => p.profile);
  const showcase = useProfile((p) => p.profile.equipped);
  const balance = useWallet((w) => w.balance);
  const [tab, setTab] = useState<Tab>('friends');
  const [friendInput, setFriendInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [inviteGame, setInviteGame] = useState<TableInvite['game']>('poker');
  const [specName, setSpecName] = useState(() => (usePolish.getState().lang === 'en' ? 'Guest' : 'Invité'));
  const [roomFilter, setRoomFilter] = useState('toutes');
  const [gameFilter, setGameFilter] = useState('tous');
  const [range, setRange] = useState<BoardRange>('week');
  const [replayShot, setReplayShot] = useState<{ game: ReplayGame; win: number; steps: number }>({ game: 'roulette', win: 0, steps: 0 });
  const [replayCodeInput, setReplayCodeInput] = useState('');
  const [replayNotice, setReplayNotice] = useState<string | null>(null);
  const [activeReplay, setActiveReplay] = useState<string | null>(null);
  const [rIdx, setRIdx] = useState(0);
  const [rSpeed, setRSpeed] = useState<number>(1);
  const [rPlay, setRPlay] = useState(false);
  const stageLook = meta3DLook({ table: showcase.table, effect: 'gold', emote: '😀', name: profile.name });
  const [stageFelt, setStageFelt] = useState(stageLook.felt);
  const [stageEmote, setStageEmote] = useState('😀');
  const [stageEffect, setStageEffect] = useState('none');
  const [stageTick, setStageTick] = useState(0);

  const replay = s.replays.find((r) => r.id === activeReplay) ?? null;
  useEffect(() => {
    if (!rPlay || !replay) return;
    if (rIdx >= replay.steps.length - 1) return;
    const last = replay.steps.length - 1;
    const id = window.setTimeout(() => {
      if (rIdx >= last - 1) { setRIdx(last); setRPlay(false); } else setRIdx((i) => nextStepIndex(i, replay.steps.length, 1));
    }, stepDurationMs(rSpeed));
    return () => window.clearTimeout(id);
  }, [rPlay, rIdx, rSpeed, replay]);

  const runChat = () => {
    const text = chatInput.trim();
    if (!text) return;
    audio.unlock();
    const res = s.sendMessage(text);
    if (res.ok) setChatInput('');
    if (res.action === 'friends') setTab('friends');
    if (res.action === 'invite') setTab('invites');
    if (res.action === 'table') setTab('invites');
  };

  const makeShotReplay = () => {
    const steps = replayShot.game === 'roulette'
      ? [{ label: L(lang, 'Mise placée', 'Bet placed'), detail: L(lang, `${replayShot.game} · mise 50 RC`, `${replayShot.game} · 50 RC bet`) }, { label: L(lang, 'Lancer de bille', 'Ball spin'), detail: L(lang, 'La roue tourne…', 'The wheel spins…') }, { label: L(lang, 'Résultat', 'Result'), detail: L(lang, 'Numéro 17 · rouge', 'Number 17 · red'), pot: 50, win: replayShot.win }]
      : replayShot.game === 'blackjack'
        ? [{ label: L(lang, 'Mise', 'Bet'), detail: L(lang, 'Mise 50 RC', '50 RC bet') }, { label: L(lang, 'Distribution', 'Deal'), detail: L(lang, 'Joueur : 10 + 8 = 18 · Croupier : 7 visible', 'Player: 10 + 8 = 18 · Dealer: 7 showing') }, { label: L(lang, 'Décision', 'Decision'), detail: L(lang, 'Le joueur reste', 'Player stands') }, { label: L(lang, 'Résultat', 'Result'), detail: L(lang, 'Croupier saute (24) — joueur gagne', 'Dealer busts (24) — player wins'), pot: 50, win: replayShot.win }]
        : replayShot.game === 'poker'
          ? [{ label: 'Blinds', detail: L(lang, 'Petite blind 10 · Grosse blind 20', 'Small blind 10 · Big blind 20') }, { label: L(lang, 'Préflop', 'Preflop'), detail: L(lang, 'Mise 40 · suivi par 2 joueurs', 'Bet 40 · called by 2 players') }, { label: 'Flop', detail: 'A♠ K♦ 7♣' }, { label: L(lang, 'Rivière', 'River'), detail: L(lang, 'Le joueur mise 100, adversaire se couche', 'Player bets 100, opponent folds') }, { label: L(lang, 'Résultat', 'Result'), detail: L(lang, 'Gain du pot', 'Pot won'), pot: 180, win: replayShot.win }]
          : [{ label: L(lang, 'Lancer de dés', 'Dice roll'), detail: L(lang, '7 sorti au premier lancer', '7 rolled on the first throw') }, { label: L(lang, 'Deuxième lancer', 'Second roll'), detail: L(lang, 'Point établi : 5', 'Point established: 5') }, { label: L(lang, 'Résultat', 'Result'), detail: L(lang, '5 refait avant 7', '5 repeated before 7'), pot: 50, win: replayShot.win }];
    const rp = s.recordReplay(replayShot.game, 50, replayShot.win, steps);
    setActiveReplay(rp.id); setRIdx(0); setRPlay(false); audio.chip();
  };

  const shareReplay = (rp: ReplayRecord) => {
    const code = replayCode(rp);
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setReplayNotice(L(lang, `Code de replay copié : ${code}`, `Replay code copied: ${code}`));
  };
  const loadReplayByCode = () => {
    const code = replayCodeInput.trim().toUpperCase();
    if (!isReplayCode(code)) { setReplayNotice(L(lang, 'Code de replay invalide.', 'Invalid replay code.')); return; }
    const found = s.replays.find((r) => replayCode(r) === code);
    if (found) { setActiveReplay(found.id); setRIdx(0); setRPlay(false); setReplayNotice(L(lang, 'Replay chargé.', 'Replay loaded.')); }
    else setReplayNotice(L(lang, `Code valide (${code.split(':')[0]}) mais ce coup n’est pas dans votre historique local : seul le joueur qui l’a enregistré peut le rejouer.`, `Valid code (${code.split(':')[0]}) but this hand is not in your local history: only the player who recorded it can replay it.`));
  };

  const rows = s.boardRows(roomFilter, gameFilter, range);
  const pendingInvites = s.invites.filter((i) => i.status === 'pending');
  return (
    <div className="modal bonus-modal social-modal" role="dialog" aria-modal="true" aria-labelledby="social-title">
      <div className="modal__card modal__card--wide bonus-card social-card">
        <div className="bonus-head">
          <div>
            <p className="modal__eyebrow">Royale Casino · {L(lang, 'Phase bonus 10', 'Bonus phase 10')} · {friendCodeFor(profile.name)}</p>
            <h2 id="social-title" className="modal__title">{L(lang, 'Social', 'Social')}</h2>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {balance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC</span>
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer le social', 'Close social')} onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="bonus-tabs" role="tablist" aria-label={L(lang, 'Social', 'Social')}>
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`bonus-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => { audio.unlock(); audio.click(); setTab(t.id); }}>
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.fr, t.en)}
              {t.id === 'invites' && pendingInvites.length > 0 ? ` (${pendingInvites.length})` : ''}
            </button>
          ))}
        </div>
        <div className="bonus-body social-body">
          {s.lastNotice && <p className="bonus-notice" role="status" onClick={s.clearNotice}>{msg(lang, s.lastNotice)}</p>}

          {tab === 'friends' && (
            <div className="social-friends">
              <div className="social-row">
                <input value={friendInput} onChange={(e) => setFriendInput(e.target.value)} placeholder={L(lang, 'Pseudo ou code d’ami (ex. ABC234)', 'Nickname or friend code (e.g. ABC234)')} aria-label={L(lang, 'Pseudo ou code d’ami', 'Nickname or friend code')} />
                <button type="button" className="btn btn--gold btn--sm" onClick={() => { const r = s.addFriend(/^[A-Za-z0-9]{6}$/.test(friendInput.trim()) ? { code: friendInput } : { name: friendInput }); if (r.ok) setFriendInput(''); }}>➕ {L(lang, 'Ajouter', 'Add')}</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={s.simulateIncoming}>📨 {L(lang, 'Simuler une demande (démo solo)', 'Simulate a request (solo demo)')}</button>
              </div>
              <p className="meta-small">{L(lang, 'Votre code d’ami :', 'Your friend code:')} <b className="social-code">{friendCodeFor(profile.name)}</b> — {L(lang, 'partagez-le pour recevoir des demandes. En solo, les demandes reçues se simulent localement ; en ligne, elles passent par le serveur.', 'share it to receive requests. Solo, incoming requests are simulated locally; online, they go through the server.')}</p>
              <h4>{L(lang, 'Demandes', 'Requests')} ({s.friends.requests.length})</h4>
              {s.friends.requests.length === 0 && <p className="meta-small">{L(lang, 'Aucune demande en attente.', 'No pending requests.')}</p>}
              {s.friends.requests.map((r) => (
                <div key={r.id} className="social-item">
                  <div><b>{r.fromName}</b> <small>{r.direction === 'sent' ? L(lang, 'envoyée', 'sent') : L(lang, 'reçue', 'received')} · {r.fromCode} · {fmtTime(r.at)}</small></div>
                  <div className="social-actions">
                    {r.direction === 'received' && <button type="button" className="btn btn--gold btn--sm" onClick={() => s.acceptRequest(r.id)}>{L(lang, 'Accepter', 'Accept')}</button>}
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.refuseRequest(r.id)}>{r.direction === 'sent' ? L(lang, 'Annuler', 'Cancel') : L(lang, 'Refuser', 'Decline')}</button>
                  </div>
                </div>
              ))}
              <h4>{L(lang, 'Mes amis', 'My friends')} ({s.friends.friends.length})</h4>
              {s.friends.friends.length === 0 && <p className="meta-small">{L(lang, 'Aucun ami pour l’instant. Ajoutez un pseudo ou un code, puis simulez une demande pour tester en solo.', 'No friends yet. Add a nickname or code, then simulate a request to test solo.')}</p>}
              {s.friends.friends.map((f) => (
                <div key={f.id} className="social-item">
                  <div>
                    <b>{f.name}</b> <span className={`social-dot is-${f.status}`} aria-hidden="true" />
                    <small>{msg(lang, presenceLabel(f))} · {f.code}</small>
                  </div>
                  <div className="social-actions">
                    <button type="button" className="btn btn--ghost btn--sm" disabled={f.status !== 'room'} onClick={() => s.joinFriendRoom(f.id)}>🚪 {L(lang, 'Rejoindre la salle', 'Join room')}</button>
                    <select value={inviteGame} onChange={(e) => setInviteGame(e.target.value as TableInvite['game'])} aria-label={L(lang, 'Jeu de l’invitation', 'Invite game')}>
                      <option value="poker">{L(lang, 'Poker privé', 'Private poker')}</option><option value="blackjack">Blackjack</option><option value="roulette">Roulette</option>
                    </select>
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => s.inviteFriend(f.id, inviteGame)}>✉️ {L(lang, 'Inviter à une table', 'Invite to a table')}</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.removeFriend(f.id)}>{L(lang, 'Supprimer', 'Remove')}</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'invites' && (
            <div className="social-invites">
              <h4>{L(lang, 'Invitations à une table privée', 'Private table invites')} ({s.invites.length})</h4>
              {s.invites.length === 0 && <p className="meta-small">{L(lang, 'Aucune invitation. Invitez un ami depuis l’onglet Amis : un code de table privée est créé (même principe que le poker privé par code).', 'No invites. Invite a friend from the Friends tab: a private table code is created (same idea as private poker by code).')}</p>}
              {s.invites.map((inv) => (
                <div key={inv.id} className="social-item">
                  <div>
                    <b>{inv.game === 'poker' ? L(lang, '♠️ Poker privé', '♠️ Private poker') : inv.game === 'blackjack' ? '🃏 Blackjack' : '🔴 Roulette'}</b>
                    <small>{inv.fromName} → {inv.toName} · {L(lang, 'code table', 'table code')} <b className="social-code">{inv.tableCode}</b> · {inv.status === 'pending' ? L(lang, 'en attente', 'pending') : inv.status === 'accepted' ? L(lang, 'acceptée', 'accepted') : L(lang, 'refusée', 'declined')}</small>
                  </div>
                  <div className="social-actions">
                    {inv.status === 'pending' && <>
                      <button type="button" className="btn btn--gold btn--sm" onClick={() => { const r = s.answerInvite(inv.id, true); if (r.ok) setTab('friends'); }}>{L(lang, 'Accepter', 'Accept')}</button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.answerInvite(inv.id, false)}>{L(lang, 'Refuser', 'Decline')}</button>
                    </>}
                    {inv.status === 'accepted' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { void navigator.clipboard?.writeText(inv.tableCode).catch(() => undefined); }}>{L(lang, 'Copier le code', 'Copy code')}</button>}
                  </div>
                </div>
              ))}
              <p className="meta-small">{L(lang, 'Pour rejoindre : ouvrez la carte du casino → salon Poker →', 'To join: open the casino map → Poker room →')} <b>{L(lang, 'Table privée (code d’invitation)', 'Private table (invite code)')}</b> → {L(lang, 'collez le code. En ligne, l’invitation arrive aussi par Socket.IO ; en solo, elle reste dans cette liste.', 'paste the code. Online, the invite also arrives via Socket.IO; solo, it stays in this list.')}</p>
            </div>
          )}

          {tab === 'chat' && (
            <div className="social-chat">
              <div className="social-chat__log" aria-live="polite">
                {s.chat.length === 0 && <p className="meta-small">{L(lang, 'Aucun message. Essayez /amis, /inviter Zoé ou /table poker.', 'No messages. Try /amis, /inviter Zoé or /table poker.')}</p>}
                {s.chat.slice(-30).map((m) => (
                  <p key={m.id}><b>{m.from}</b> <small>{fmtTime(m.at)}</small> {m.text}</p>
                ))}
              </div>
              <div className="social-row">
                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') runChat(); }} maxLength={160} placeholder={L(lang, 'Message ou commande : /amis, /inviter <pseudo>, /table poker', 'Message or command: /amis, /inviter <pseudo>, /table poker')} aria-label={L(lang, 'Message de salon', 'Room message')} />
                <button type="button" className="btn btn--gold btn--sm" onClick={runChat}>{L(lang, 'Envoyer', 'Send')}</button>
              </div>
              <div className="social-emotes">
                <small>{L(lang, 'Roue d’émotes', 'Emote wheel')}</small>
                <div className="social-emotes__row">
                  {EMOTE_WHEEL.map((e) => <button key={e} type="button" className="social-emote" onClick={() => { s.react(e); s.sendMessage(e); }} aria-label={L(lang, `Émote ${e}`, `Emote ${e}`)}>{e}</button>)}
                </div>
                <small>{L(lang, 'Réactions rapides (emoji flottant)', 'Quick reactions (floating emoji)')}</small>
                <div className="social-emotes__row">
                  {QUICK_REACTIONS.map((e) => <button key={e} type="button" className="social-emote is-quick" onClick={() => s.react(e)}>{e}</button>)}
                </div>
              </div>
              <p className="meta-small">{L(lang, 'Commandes :', 'Commands:')} {SLASH_COMMANDS.map((c) => `${c.cmd} (${msg(lang, c.help)})`).join(' · ')}</p>
              <p className="meta-small">{L(lang, 'Anti-spam : 1 message toutes les 0,9 s, doublons refusés 8 s, liens interdits. En ligne : chat par salle (serveur) et chat de table.', 'Anti-spam: 1 message every 0.9 s, duplicates rejected for 8 s, links forbidden. Online: per-room chat (server) and table chat.')}</p>
              <div className="social-float" aria-hidden="true">
                {s.reactions.map((r) => <span key={r.id} className="social-float__emoji" style={{ left: `${r.x}%` }}>{r.emoji}</span>)}
              </div>
            </div>
          )}

          {tab === 'spectators' && (
            <div className="social-spec">
              <h4>{L(lang, 'Mode spectateur · table en direct', 'Spectator mode · live table')}</h4>
              <p className="meta-small">{L(lang, 'Le spectateur voit toutes les cartes (aucune carte cachée), reçoit les mises à jour en direct et peut quitter à tout moment. Liste des spectateurs de la table ci-dessous.', 'A spectator sees every card (none hidden), gets live updates and can leave at any time. The table’s spectators are listed below.')}</p>
              <div className="social-row">
                <input value={specName} onChange={(e) => setSpecName(e.target.value)} placeholder={L(lang, 'Pseudo du spectateur', 'Spectator nickname')} aria-label={L(lang, 'Pseudo du spectateur', 'Spectator nickname')} />
                <button type="button" className="btn btn--gold btn--sm" onClick={() => s.addSpectatorLocal(specName)}>👁️ {L(lang, 'Rejoindre comme spectateur', 'Join as spectator')}</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.leaveSpectator()}>{L(lang, 'Quitter la table', 'Leave table')}</button>
              </div>
              <div className="social-table">
                <div className="social-table__felt">♠️ {L(lang, 'Table en direct', 'Live table')} · {s.spectators.length} {L(lang, 'spectateur(s)', 'spectator(s)')}</div>
                <ul>
                  {s.spectators.length === 0 && <li className="meta-small">{L(lang, 'Personne ne regarde cette table.', 'Nobody is watching this table.')}</li>}
                  {s.spectators.map((sp) => (
                    <li key={sp.id}><b>{sp.name}</b> <small>{L(lang, 'depuis', 'since')} {fmtTime(sp.since)}</small> <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.leaveSpectator(sp.id)}>{L(lang, 'Retirer', 'Remove')}</button></li>
                  ))}
                </ul>
                <p className="meta-small">{L(lang, 'En ligne : événements `table:spectate` / `table:unspectate` et diffusion `table:spectators` (serveur autoritaire).', 'Online: `table:spectate` / `table:unspectate` events and `table:spectators` broadcast (server-authoritative).')}</p>
              </div>
            </div>
          )}

          {tab === 'boards' && (
            <div className="social-boards">
              <div className="social-row">
                <label>{L(lang, 'Salle', 'Room')} <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} aria-label={L(lang, 'Salle', 'Room')}>{BOARD_ROOM_OPTIONS.map((r) => <option key={r} value={r}>{roomOptionLabel(lang, r)}</option>)}</select></label>
                <label>{L(lang, 'Jeu', 'Game')} <select value={gameFilter} onChange={(e) => setGameFilter(e.target.value)} aria-label={L(lang, 'Jeu', 'Game')}>{BOARD_GAME_OPTIONS.map((g) => <option key={g} value={g}>{gameOptionLabel(lang, g)}</option>)}</select></label>
                <label>{L(lang, 'Période', 'Period')} <select value={range} onChange={(e) => setRange(e.target.value as BoardRange)} aria-label={L(lang, 'Période', 'Period')}><option value="day">{L(lang, 'Jour', 'Day')}</option><option value="week">{L(lang, 'Semaine', 'Week')}</option><option value="season">{L(lang, 'Saison', 'Season')}</option></select></label>
              </div>
              <table className="social-board">
                <thead><tr><th>#</th><th>{L(lang, 'Joueur', 'Player')}</th><th>{L(lang, 'Gains nets RC', 'Net RC winnings')}</th><th>{L(lang, 'Parties', 'Rounds')}</th><th>{L(lang, 'Gagnées', 'Won')}</th></tr></thead>
                <tbody>
                  {rows.map((r) => <tr key={r.name} className={r.name === profile.name ? 'is-me' : ''}><td>{r.rank}</td><td>{r.name}</td><td>{r.score.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}</td><td>{r.games}</td><td>{r.win}</td></tr>)}
                  {rows.length === 0 && <tr><td colSpan={5} className="meta-small">{L(lang, 'Aucune partie sur cette période pour ce filtre.', 'No rounds in this period for this filter.')}</td></tr>}
                </tbody>
              </table>
              <p className="meta-small">{L(lang, 'Classements par salle et par jeu (jour / semaine / saison), calculés depuis l’historique local ; en ligne, `social:board` agrège les résultats validés par le serveur.', 'Leaderboards by room and game (day / week / season), computed from local history; online, `social:board` aggregates server-validated results.')}</p>
            </div>
          )}

          {tab === 'replay' && (
            <div className="social-replay">
              <div className="social-row">
                <label>{L(lang, 'Jeu', 'Game')} <select value={replayShot.game} onChange={(e) => setReplayShot((v) => ({ ...v, game: e.target.value as ReplayGame }))} aria-label={L(lang, 'Jeu du replay', 'Replay game')}><option value="roulette">Roulette</option><option value="blackjack">Blackjack</option><option value="poker">Poker</option><option value="craps">Craps</option></select></label>
                <label>{L(lang, 'Gain RC', 'RC win')} <input type="number" min={0} max={9999} value={replayShot.win} onChange={(e) => setReplayShot((v) => ({ ...v, win: Math.max(0, Math.min(9999, Number(e.target.value) || 0)) }))} aria-label={L(lang, 'Gain du coup', 'Hand winnings')} /></label>
                <button type="button" className="btn btn--gold btn--sm" onClick={makeShotReplay}>🎬 {L(lang, 'Enregistrer un coup (exemple)', 'Record a hand (sample)')}</button>
              </div>
              <p className="meta-small">{L(lang, 'Les coups des tables (roulette, blackjack, poker, craps) sont enregistrés étape par étape. Codes de replay partageables : jeu, date, mise, gain, nombre d’étapes, joueur et somme de contrôle.', 'Table hands (roulette, blackjack, poker, craps) are recorded step by step. Shareable replay codes: game, date, bet, win, step count, player and checksum.')}</p>
              {replayNotice && <p className="bonus-notice" role="status" onClick={() => setReplayNotice(null)}>{replayNotice}</p>}
              <div className="social-row">
                <input value={replayCodeInput} onChange={(e) => setReplayCodeInput(e.target.value)} placeholder={L(lang, 'Coller un code de replay', 'Paste a replay code')} aria-label={L(lang, 'Code de replay', 'Replay code')} />
                <button type="button" className="btn btn--ghost btn--sm" onClick={loadReplayByCode}>{L(lang, 'Charger', 'Load')}</button>
              </div>
              <h4>{L(lang, 'Mes replays', 'My replays')} ({s.replays.length})</h4>
              {s.replays.length === 0 && <p className="meta-small">{L(lang, 'Aucun replay enregistré. Utilisez le bouton ci-dessus pour créer un coup de démonstration, ou jouez une partie en ligne.', 'No replays saved. Use the button above to create a sample hand, or play an online game.')}</p>}
              {s.replays.slice().reverse().map((rp) => (
                <div key={rp.id} className={`social-item${activeReplay === rp.id ? ' is-active' : ''}`}>
                  <div><b>{rp.game === 'roulette' ? '🔴' : rp.game === 'blackjack' ? '🃏' : rp.game === 'poker' ? '♠️' : '🎲'} {rp.player}</b> <small>{new Date(rp.at).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} · {L(lang, 'mise', 'bet')} {rp.bet} RC · {L(lang, 'gain', 'win')} {rp.win} RC · {rp.steps.length} {L(lang, 'étapes', 'steps')}</small></div>
                  <div className="social-actions">
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => { setActiveReplay(rp.id); setRIdx(0); setRPlay(false); }}>▶ {L(lang, 'Revoir', 'Watch')}</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => shareReplay(rp)}>🔗 {L(lang, 'Copier le code', 'Copy code')}</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.deleteReplay(rp.id)}>{L(lang, 'Supprimer', 'Delete')}</button>
                  </div>
                </div>
              ))}
              {replay && (
                <div className="social-player">
                  <div className="social-player__head">
                    <b>{L(lang, 'Replay', 'Replay')} {replay.game} — {replay.player}</b>
                    <span>{L(lang, 'Étape', 'Step')} {rIdx + 1}/{replay.steps.length}</span>
                  </div>
                  <div className="social-player__bar"><span style={{ width: `${((rIdx + 1) / replay.steps.length) * 100}%` }} /></div>
                  <div className="social-player__step">
                    <b>{msg(lang, stepAt(replay, rIdx)?.label ?? '')}</b>
                    <p>{msg(lang, stepAt(replay, rIdx)?.detail ?? '')}</p>
                    {stepAt(replay, rIdx)?.win !== undefined && <small>{L(lang, 'Gain :', 'Win:')} {stepAt(replay, rIdx)?.win} RC</small>}
                  </div>
                  <div className="social-row">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRIdx((i) => nextStepIndex(i, replay.steps.length, -1))}>◀ {L(lang, 'Précédent', 'Previous')}</button>
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => { if (rIdx >= replay.steps.length - 1) setRIdx(0); setRPlay((p) => !p); }}>{rPlay ? L(lang, '⏸ Pause', '⏸ Pause') : L(lang, '▶ Lecture', '▶ Play')}</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRIdx((i) => nextStepIndex(i, replay.steps.length, 1))}>{L(lang, 'Suivant', 'Next')} ▶</button>
                    <label>{L(lang, 'Vitesse', 'Speed')} <select value={rSpeed} onChange={(e) => setRSpeed(Number(e.target.value))} aria-label={L(lang, 'Vitesse de lecture', 'Playback speed')}>{REPLAY_SPEEDS.map((v) => <option key={v} value={v}>×{v}</option>)}</select></label>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'stage' && (
            <div className="social-stagewrap">
              <h4>{L(lang, 'Objets méta visibles en 3D (scène Three.js réelle)', 'Meta items visible in 3D (real Three.js scene)')}</h4>
              <p className="meta-small">{L(lang, 'Le tapis équipé colore la feutrine des tables 3D (salles Blackjack, Poker, Roulette et table de démonstration). L’émote s’affiche en bulle au-dessus du personnage et l’effet (or, royal, tempête, Tempête du Kraken) entoure le joueur. En Phase 14, le tapis Nébuleuse, l’émote Comète (☄️) et l’effet Tempête du Kraken s’affichent aussi dans les salles Salon Astral et Taverne du Pirate quand ils sont équipés.', 'The equipped felt colours the 3D tables (Blackjack, Poker, Roulette rooms and the demo table). The emote shows in a bubble above the character and the effect (gold, royal, tempest, Kraken Tempest) surrounds the player. Since Phase 14, the Nebula felt, Comet emote (☄️) and Kraken Tempest effect also appear in the Astral Lounge and Pirate Tavern rooms when equipped.')}</p>
              <Meta3DStage key={stageTick} felt={stageFelt} effect={stageEffect} emote={stageEmote} name={profile.name} />
              <div className="social-row">
                <label>{L(lang, 'Tapis', 'Felt')} <select value={stageFelt} onChange={(e) => setStageFelt(e.target.value)} aria-label={L(lang, 'Tapis 3D', '3D felt')}>
                  <option value="#0f5a38">{L(lang, 'Vert classique', 'Classic green')}</option><option value="#4a1224">{L(lang, 'Bordeaux royal', 'Royal burgundy')}</option><option value="#10224a">{L(lang, 'Bleu nuit', 'Midnight blue')}</option><option value="#2a2214">{L(lang, 'Or et noir', 'Gold and black')}</option>
                  <option value="#0d3a66">{L(lang, 'Tapis Océan', 'Ocean felt')}</option><option value="#7a2c4a">{L(lang, 'Tapis Crépuscule', 'Twilight felt')}</option><option value="#1e1a52">{L(lang, 'Tapis Galaxie', 'Galaxy felt')}</option><option value="#0f6a4a">{L(lang, 'Tapis Émeraude', 'Emerald felt')}</option>
                  <option value="#241a5e">{L(lang, 'Tapis Nébuleuse (Saison 2)', 'Nebula felt (Season 2)')}</option>
                </select></label>
                <label>{L(lang, 'Émote', 'Emote')} <select value={stageEmote} onChange={(e) => setStageEmote(e.target.value)} aria-label={L(lang, 'Émote 3D', '3D emote')}>{['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀', '☄️'].map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
                <label>{L(lang, 'Effet', 'Effect')} <select value={stageEffect} onChange={(e) => setStageEffect(e.target.value)} aria-label={L(lang, 'Effet 3D', '3D effect')}><option value="none">{L(lang, 'Aucun', 'None')}</option><option value="gold">{L(lang, 'Pluie d’or', 'Golden rain')}</option><option value="royal">{L(lang, 'Éclat royal', 'Royal glow')}</option><option value="tempest">{L(lang, 'Tempête', 'Tempest')}</option><option value="kraken">{L(lang, 'Tempête du Kraken (Saison 2)', 'Kraken Tempest (Season 2)')}</option></select></label>
                <button type="button" className="btn btn--gold btn--sm" onClick={() => { s.react(stageEmote); setStageTick((t) => t + 1); }}>{L(lang, 'Tester en 3D', 'Preview in 3D')}</button>
              </div>
              <p className="meta-small">{L(lang, 'Équipement actuel : tapis', 'Current gear: felt')} « {msg(lang, showcase.table)} », {L(lang, 'titre', 'title')} « {msg(lang, showcase.title)} ». {L(lang, 'Les objets achetés dans Saison & Pass s’équipent depuis la vitrine ; la feutrine 3D lit le tapis équipé au chargement des salles.', 'Items bought in Season & Pass are equipped from the showcase; the 3D felt reads the equipped felt when rooms load.')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
