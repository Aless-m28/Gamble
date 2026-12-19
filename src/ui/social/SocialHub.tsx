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

type Tab = 'friends' | 'invites' | 'chat' | 'spectators' | 'boards' | 'replay' | 'stage';
const TABS: Array<{ id: Tab; icon: string; label: string }> = [
  { id: 'friends', icon: '👥', label: 'Amis' },
  { id: 'invites', icon: '✉️', label: 'Invitations' },
  { id: 'chat', icon: '💬', label: 'Chat & émotes' },
  { id: 'spectators', icon: '👁️', label: 'Spectateurs' },
  { id: 'boards', icon: '🏆', label: 'Classements' },
  { id: 'replay', icon: '🎬', label: 'Replay' },
  { id: 'stage', icon: '✨', label: 'Objets 3D' },
];

function fmtTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Mini scène Three.js réelle : tapis (feutrine), personnage, bulle d'émote et effet lié au joueur. */
function Meta3DStage({ felt, effect, emote, name }: { felt: string; effect: string; emote: string; name: string }) {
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
  return <div className="social-stage" ref={host} role="img" aria-label={`Scène 3D : tapis ${felt}, émote ${emote}, effet ${effect}`} />;
}

export default function SocialHub({ onClose }: { onClose: () => void }) {
  const s = useSocial();
  const profile = useProfile((p) => p.profile);
  const showcase = useProfile((p) => p.profile.equipped);
  const balance = useWallet((w) => w.balance);
  const [tab, setTab] = useState<Tab>('friends');
  const [friendInput, setFriendInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [inviteGame, setInviteGame] = useState<TableInvite['game']>('poker');
  const [specName, setSpecName] = useState('Invité');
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
      ? [{ label: 'Mise placée', detail: `${replayShot.game} · mise 50 RC` }, { label: 'Lancer de bille', detail: 'La roue tourne…' }, { label: 'Résultat', detail: 'Numéro 17 · rouge', pot: 50, win: replayShot.win }]
      : replayShot.game === 'blackjack'
        ? [{ label: 'Mise', detail: 'Mise 50 RC' }, { label: 'Distribution', detail: 'Joueur : 10 + 8 = 18 · Croupier : 7 visible' }, { label: 'Décision', detail: 'Le joueur reste' }, { label: 'Résultat', detail: 'Croupier saute (24) — joueur gagne', pot: 50, win: replayShot.win }]
        : replayShot.game === 'poker'
          ? [{ label: 'Blinds', detail: 'Petite blind 10 · Grosse blind 20' }, { label: 'Préflop', detail: 'Mise 40 · suivi par 2 joueurs' }, { label: 'Flop', detail: 'A♠ K♦ 7♣' }, { label: 'Rivière', detail: 'Le joueur mise 100, adversaire se couche' }, { label: 'Résultat', detail: 'Gain du pot', pot: 180, win: replayShot.win }]
          : [{ label: 'Lancer de dés', detail: '7 sorti au premier lancer' }, { label: 'Deuxième lancer', detail: 'Point établi : 5' }, { label: 'Résultat', detail: '5 refait avant 7', pot: 50, win: replayShot.win }];
    const rp = s.recordReplay(replayShot.game, 50, replayShot.win, steps);
    setActiveReplay(rp.id); setRIdx(0); setRPlay(false); audio.chip();
  };

  const shareReplay = (rp: ReplayRecord) => {
    const code = replayCode(rp);
    void navigator.clipboard?.writeText(code).catch(() => undefined);
    setReplayNotice(`Code de replay copié : ${code}`);
  };
  const loadReplayByCode = () => {
    const code = replayCodeInput.trim().toUpperCase();
    if (!isReplayCode(code)) { setReplayNotice('Code de replay invalide.'); return; }
    const found = s.replays.find((r) => replayCode(r) === code);
    if (found) { setActiveReplay(found.id); setRIdx(0); setRPlay(false); setReplayNotice('Replay chargé.'); }
    else setReplayNotice(`Code valide (${code.split(':')[0]}) mais ce coup n’est pas dans votre historique local : seul le joueur qui l’a enregistré peut le rejouer.`);
  };

  const rows = s.boardRows(roomFilter, gameFilter, range);
  const pendingInvites = s.invites.filter((i) => i.status === 'pending');
  return (
    <div className="modal bonus-modal social-modal" role="dialog" aria-modal="true" aria-labelledby="social-title">
      <div className="modal__card modal__card--wide bonus-card social-card">
        <div className="bonus-head">
          <div>
            <p className="modal__eyebrow">Royale Casino · Phase bonus 10 · {friendCodeFor(profile.name)}</p>
            <h2 id="social-title" className="modal__title">Social</h2>
          </div>
          <div className="bonus-head__right">
            <span className="bonus-wallet">💰 {balance.toLocaleString('fr-FR')} RC</span>
            <button type="button" className="prog-close" aria-label="Fermer le social" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="bonus-tabs" role="tablist" aria-label="Social">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`bonus-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => { audio.unlock(); audio.click(); setTab(t.id); }}>
              <span aria-hidden="true">{t.icon}</span> {t.label}
              {t.id === 'invites' && pendingInvites.length > 0 ? ` (${pendingInvites.length})` : ''}
            </button>
          ))}
        </div>
        <div className="bonus-body social-body">
          {s.lastNotice && <p className="bonus-notice" role="status" onClick={s.clearNotice}>{s.lastNotice}</p>}

          {tab === 'friends' && (
            <div className="social-friends">
              <div className="social-row">
                <input value={friendInput} onChange={(e) => setFriendInput(e.target.value)} placeholder="Pseudo ou code d’ami (ex. ABC234)" aria-label="Pseudo ou code d’ami" />
                <button type="button" className="btn btn--gold btn--sm" onClick={() => { const r = s.addFriend(/^[A-Za-z0-9]{6}$/.test(friendInput.trim()) ? { code: friendInput } : { name: friendInput }); if (r.ok) setFriendInput(''); }}>➕ Ajouter</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={s.simulateIncoming}>📨 Simuler une demande (démo solo)</button>
              </div>
              <p className="meta-small">Votre code d’ami : <b className="social-code">{friendCodeFor(profile.name)}</b> — partagez-le pour recevoir des demandes. En solo, les demandes reçues se simulent localement ; en ligne, elles passent par le serveur.</p>
              <h4>Demandes ({s.friends.requests.length})</h4>
              {s.friends.requests.length === 0 && <p className="meta-small">Aucune demande en attente.</p>}
              {s.friends.requests.map((r) => (
                <div key={r.id} className="social-item">
                  <div><b>{r.fromName}</b> <small>{r.direction === 'sent' ? 'envoyée' : 'reçue'} · {r.fromCode} · {fmtTime(r.at)}</small></div>
                  <div className="social-actions">
                    {r.direction === 'received' && <button type="button" className="btn btn--gold btn--sm" onClick={() => s.acceptRequest(r.id)}>Accepter</button>}
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.refuseRequest(r.id)}>{r.direction === 'sent' ? 'Annuler' : 'Refuser'}</button>
                  </div>
                </div>
              ))}
              <h4>Mes amis ({s.friends.friends.length})</h4>
              {s.friends.friends.length === 0 && <p className="meta-small">Aucun ami pour l’instant. Ajoutez un pseudo ou un code, puis simulez une demande pour tester en solo.</p>}
              {s.friends.friends.map((f) => (
                <div key={f.id} className="social-item">
                  <div>
                    <b>{f.name}</b> <span className={`social-dot is-${f.status}`} aria-hidden="true" />
                    <small>{presenceLabel(f)} · {f.code}</small>
                  </div>
                  <div className="social-actions">
                    <button type="button" className="btn btn--ghost btn--sm" disabled={f.status !== 'room'} onClick={() => s.joinFriendRoom(f.id)}>🚪 Rejoindre la salle</button>
                    <select value={inviteGame} onChange={(e) => setInviteGame(e.target.value as TableInvite['game'])} aria-label="Jeu de l’invitation">
                      <option value="poker">Poker privé</option><option value="blackjack">Blackjack</option><option value="roulette">Roulette</option>
                    </select>
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => s.inviteFriend(f.id, inviteGame)}>✉️ Inviter à une table</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.removeFriend(f.id)}>Supprimer</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'invites' && (
            <div className="social-invites">
              <h4>Invitations à une table privée ({s.invites.length})</h4>
              {s.invites.length === 0 && <p className="meta-small">Aucune invitation. Invitez un ami depuis l’onglet Amis : un code de table privée est créé (même principe que le poker privé par code).</p>}
              {s.invites.map((inv) => (
                <div key={inv.id} className="social-item">
                  <div>
                    <b>{inv.game === 'poker' ? '♠️ Poker privé' : inv.game === 'blackjack' ? '🃏 Blackjack' : '🔴 Roulette'}</b>
                    <small>{inv.fromName} → {inv.toName} · code table <b className="social-code">{inv.tableCode}</b> · {inv.status === 'pending' ? 'en attente' : inv.status === 'accepted' ? 'acceptée' : 'refusée'}</small>
                  </div>
                  <div className="social-actions">
                    {inv.status === 'pending' && <>
                      <button type="button" className="btn btn--gold btn--sm" onClick={() => { const r = s.answerInvite(inv.id, true); if (r.ok) setTab('friends'); }}>Accepter</button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.answerInvite(inv.id, false)}>Refuser</button>
                    </>}
                    {inv.status === 'accepted' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { void navigator.clipboard?.writeText(inv.tableCode).catch(() => undefined); }}>Copier le code</button>}
                  </div>
                </div>
              ))}
              <p className="meta-small">Pour rejoindre : ouvrez la carte du casino → salon Poker → <b>Table privée (code d’invitation)</b> → collez le code. En ligne, l’invitation arrive aussi par Socket.IO ; en solo, elle reste dans cette liste.</p>
            </div>
          )}

          {tab === 'chat' && (
            <div className="social-chat">
              <div className="social-chat__log" aria-live="polite">
                {s.chat.length === 0 && <p className="meta-small">Aucun message. Essayez /amis, /inviter Zoé ou /table poker.</p>}
                {s.chat.slice(-30).map((m) => (
                  <p key={m.id}><b>{m.from}</b> <small>{fmtTime(m.at)}</small> {m.text}</p>
                ))}
              </div>
              <div className="social-row">
                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') runChat(); }} maxLength={160} placeholder="Message ou commande : /amis, /inviter <pseudo>, /table poker" aria-label="Message de salon" />
                <button type="button" className="btn btn--gold btn--sm" onClick={runChat}>Envoyer</button>
              </div>
              <div className="social-emotes">
                <small>Roue d’émotes</small>
                <div className="social-emotes__row">
                  {EMOTE_WHEEL.map((e) => <button key={e} type="button" className="social-emote" onClick={() => { s.react(e); s.sendMessage(e); }} aria-label={`Émote ${e}`}>{e}</button>)}
                </div>
                <small>Réactions rapides (emoji flottant)</small>
                <div className="social-emotes__row">
                  {QUICK_REACTIONS.map((e) => <button key={e} type="button" className="social-emote is-quick" onClick={() => s.react(e)}>{e}</button>)}
                </div>
              </div>
              <p className="meta-small">Commandes : {SLASH_COMMANDS.map((c) => `${c.cmd} (${c.help})`).join(' · ')}</p>
              <p className="meta-small">Anti-spam : 1 message toutes les 0,9 s, doublons refusés 8 s, liens interdits. En ligne : chat par salle (serveur) et chat de table.</p>
              <div className="social-float" aria-hidden="true">
                {s.reactions.map((r) => <span key={r.id} className="social-float__emoji" style={{ left: `${r.x}%` }}>{r.emoji}</span>)}
              </div>
            </div>
          )}

          {tab === 'spectators' && (
            <div className="social-spec">
              <h4>Mode spectateur · table en direct</h4>
              <p className="meta-small">Le spectateur voit toutes les cartes (aucune carte cachée), reçoit les mises à jour en direct et peut quitter à tout moment. Liste des spectateurs de la table ci-dessous.</p>
              <div className="social-row">
                <input value={specName} onChange={(e) => setSpecName(e.target.value)} placeholder="Pseudo du spectateur" aria-label="Pseudo du spectateur" />
                <button type="button" className="btn btn--gold btn--sm" onClick={() => s.addSpectatorLocal(specName)}>👁️ Rejoindre comme spectateur</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.leaveSpectator()}>Quitter la table</button>
              </div>
              <div className="social-table">
                <div className="social-table__felt">♠️ Table en direct · {s.spectators.length} spectateur(s)</div>
                <ul>
                  {s.spectators.length === 0 && <li className="meta-small">Personne ne regarde cette table.</li>}
                  {s.spectators.map((sp) => (
                    <li key={sp.id}><b>{sp.name}</b> <small>depuis {fmtTime(sp.since)}</small> <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.leaveSpectator(sp.id)}>Retirer</button></li>
                  ))}
                </ul>
                <p className="meta-small">En ligne : événements `table:spectate` / `table:unspectate` et diffusion `table:spectators` (serveur autoritaire).</p>
              </div>
            </div>
          )}

          {tab === 'boards' && (
            <div className="social-boards">
              <div className="social-row">
                <label>Salle <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} aria-label="Salle">{BOARD_ROOM_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
                <label>Jeu <select value={gameFilter} onChange={(e) => setGameFilter(e.target.value)} aria-label="Jeu">{BOARD_GAME_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
                <label>Période <select value={range} onChange={(e) => setRange(e.target.value as BoardRange)} aria-label="Période"><option value="day">Jour</option><option value="week">Semaine</option><option value="season">Saison</option></select></label>
              </div>
              <table className="social-board">
                <thead><tr><th>#</th><th>Joueur</th><th>Gains nets RC</th><th>Parties</th><th>Gagnées</th></tr></thead>
                <tbody>
                  {rows.map((r) => <tr key={r.name} className={r.name === profile.name ? 'is-me' : ''}><td>{r.rank}</td><td>{r.name}</td><td>{r.score.toLocaleString('fr-FR')}</td><td>{r.games}</td><td>{r.win}</td></tr>)}
                  {rows.length === 0 && <tr><td colSpan={5} className="meta-small">Aucune partie sur cette période pour ce filtre.</td></tr>}
                </tbody>
              </table>
              <p className="meta-small">Classements par salle et par jeu (jour / semaine / saison), calculés depuis l’historique local ; en ligne, `social:board` agrège les résultats validés par le serveur.</p>
            </div>
          )}

          {tab === 'replay' && (
            <div className="social-replay">
              <div className="social-row">
                <label>Jeu <select value={replayShot.game} onChange={(e) => setReplayShot((v) => ({ ...v, game: e.target.value as ReplayGame }))} aria-label="Jeu du replay"><option value="roulette">Roulette</option><option value="blackjack">Blackjack</option><option value="poker">Poker</option><option value="craps">Craps</option></select></label>
                <label>Gain RC <input type="number" min={0} max={9999} value={replayShot.win} onChange={(e) => setReplayShot((v) => ({ ...v, win: Math.max(0, Math.min(9999, Number(e.target.value) || 0)) }))} aria-label="Gain du coup" /></label>
                <button type="button" className="btn btn--gold btn--sm" onClick={makeShotReplay}>🎬 Enregistrer un coup (exemple)</button>
              </div>
              <p className="meta-small">Les coups des tables (roulette, blackjack, poker, craps) sont enregistrés étape par étape. Codes de replay partageables : jeu, date, mise, gain, nombre d’étapes, joueur et somme de contrôle.</p>
              {replayNotice && <p className="bonus-notice" role="status" onClick={() => setReplayNotice(null)}>{replayNotice}</p>}
              <div className="social-row">
                <input value={replayCodeInput} onChange={(e) => setReplayCodeInput(e.target.value)} placeholder="Coller un code de replay" aria-label="Code de replay" />
                <button type="button" className="btn btn--ghost btn--sm" onClick={loadReplayByCode}>Charger</button>
              </div>
              <h4>Mes replays ({s.replays.length})</h4>
              {s.replays.length === 0 && <p className="meta-small">Aucun replay enregistré. Utilisez le bouton ci-dessus pour créer un coup de démonstration, ou jouez une partie en ligne.</p>}
              {s.replays.slice().reverse().map((rp) => (
                <div key={rp.id} className={`social-item${activeReplay === rp.id ? ' is-active' : ''}`}>
                  <div><b>{rp.game === 'roulette' ? '🔴' : rp.game === 'blackjack' ? '🃏' : rp.game === 'poker' ? '♠️' : '🎲'} {rp.player}</b> <small>{new Date(rp.at).toLocaleString('fr-FR')} · mise {rp.bet} RC · gain {rp.win} RC · {rp.steps.length} étapes</small></div>
                  <div className="social-actions">
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => { setActiveReplay(rp.id); setRIdx(0); setRPlay(false); }}>▶ Revoir</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => shareReplay(rp)}>🔗 Copier le code</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => s.deleteReplay(rp.id)}>Supprimer</button>
                  </div>
                </div>
              ))}
              {replay && (
                <div className="social-player">
                  <div className="social-player__head">
                    <b>Replay {replay.game} — {replay.player}</b>
                    <span>Étape {rIdx + 1}/{replay.steps.length}</span>
                  </div>
                  <div className="social-player__bar"><span style={{ width: `${((rIdx + 1) / replay.steps.length) * 100}%` }} /></div>
                  <div className="social-player__step">
                    <b>{stepAt(replay, rIdx)?.label}</b>
                    <p>{stepAt(replay, rIdx)?.detail}</p>
                    {stepAt(replay, rIdx)?.win !== undefined && <small>Gain : {stepAt(replay, rIdx)?.win} RC</small>}
                  </div>
                  <div className="social-row">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRIdx((i) => nextStepIndex(i, replay.steps.length, -1))}>◀ Précédent</button>
                    <button type="button" className="btn btn--gold btn--sm" onClick={() => { if (rIdx >= replay.steps.length - 1) setRIdx(0); setRPlay((p) => !p); }}>{rPlay ? '⏸ Pause' : '▶ Lecture'}</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRIdx((i) => nextStepIndex(i, replay.steps.length, 1))}>Suivant ▶</button>
                    <label>Vitesse <select value={rSpeed} onChange={(e) => setRSpeed(Number(e.target.value))} aria-label="Vitesse de lecture">{REPLAY_SPEEDS.map((v) => <option key={v} value={v}>×{v}</option>)}</select></label>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'stage' && (
            <div className="social-stagewrap">
              <h4>Objets méta visibles en 3D (scène Three.js réelle)</h4>
              <p className="meta-small">Le tapis équipé colore la feutrine des tables 3D (salles Blackjack, Poker, Roulette et table de démonstration). L’émote s’affiche en bulle au-dessus du personnage et l’effet (or, royal, tempête, Tempête du Kraken) entoure le joueur. En Phase 14, le tapis Nébuleuse, l’émote Comète (☄️) et l’effet Tempête du Kraken s’affichent aussi dans les salles Salon Astral et Taverne du Pirate quand ils sont équipés.</p>
              <Meta3DStage key={stageTick} felt={stageFelt} effect={stageEffect} emote={stageEmote} name={profile.name} />
              <div className="social-row">
                <label>Tapis <select value={stageFelt} onChange={(e) => setStageFelt(e.target.value)} aria-label="Tapis 3D">
                  <option value="#0f5a38">Vert classique</option><option value="#4a1224">Bordeaux royal</option><option value="#10224a">Bleu nuit</option><option value="#2a2214">Or et noir</option>
                  <option value="#0d3a66">Tapis Océan</option><option value="#7a2c4a">Tapis Crépuscule</option><option value="#1e1a52">Tapis Galaxie</option><option value="#0f6a4a">Tapis Émeraude</option>
                  <option value="#241a5e">Tapis Nébuleuse (Saison 2)</option>
                </select></label>
                <label>Émote <select value={stageEmote} onChange={(e) => setStageEmote(e.target.value)} aria-label="Émote 3D">{['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀', '☄️'].map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
                <label>Effet <select value={stageEffect} onChange={(e) => setStageEffect(e.target.value)} aria-label="Effet 3D"><option value="none">Aucun</option><option value="gold">Pluie d’or</option><option value="royal">Éclat royal</option><option value="tempest">Tempête</option><option value="kraken">Tempête du Kraken (Saison 2)</option></select></label>
                <button type="button" className="btn btn--gold btn--sm" onClick={() => { s.react(stageEmote); setStageTick((t) => t + 1); }}>Tester en 3D</button>
              </div>
              <p className="meta-small">Équipement actuel : tapis « {showcase.table} », titre « {showcase.title} ». Les objets achetés dans Saison & Pass s’équipent depuis la vitrine ; la feutrine 3D lit le tapis équipé au chargement des salles.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
