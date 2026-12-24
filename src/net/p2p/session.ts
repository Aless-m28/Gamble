/**
 * Phase 45 — sessions pair à pair au-dessus d'un `DataLink`.
 * `HostSession` : l'hôte fait autorité (moteur, filtrage des cartes, diffusion).
 * `GuestSession` : l'invité envoie ses intentions et affiche l'état reçu.
 * Testables sans navigateur avec deux liens factices.
 */
import { cleanChat, HostEngine } from './hostEngine';
import {
  parseMessage,
  sanitizeAvatar,
  sanitizeIdentity,
  sanitizePlayerName,
  serializeMessage,
  isTableState,
  type HostToGuestMessage,
} from './protocol';
import type { ChatMessage, P2PIdentity, TableState } from './types';
import type { DataLink } from './transport';

export interface HostSessionOptions {
  engine: HostEngine;
  onStateChange?: () => void;
  onChat?: (message: ChatMessage) => void;
  onError?: (text: string) => void;
}

export class HostSession {
  private readonly engine: HostEngine;
  private readonly opts: HostSessionOptions;
  private readonly links = new Map<DataLink, string>();
  private chatSeq = 0;

  constructor(opts: HostSessionOptions) {
    this.opts = opts;
    this.engine = opts.engine;
  }

  /** Nombre d'invités connectés (hors hôte). */
  get guestCount(): number {
    return this.links.size;
  }

  playerIdOf(link: DataLink): string | null {
    return this.links.get(link) ?? null;
  }

  attach(link: DataLink): void {
    link.onMessage = (raw) => this.handleMessage(link, raw);
    link.onClose = () => this.handleClose(link);
  }

  private send(link: DataLink, msg: HostToGuestMessage): void {
    if (!link.open) return;
    link.send(serializeMessage(msg));
  }

  private handleMessage(link: DataLink, raw: string): void {
    const msg = parseMessage(raw);
    if (!msg) return;
    if (msg.t === 'hello') {
      const fallbackId = `guest-${Math.random().toString(36).slice(2, 10)}`;
      const player = sanitizeIdentity(msg.player, fallbackId);
      // Lot 21 — une reconnexion du même joueur remplace son ancien lien AVANT le hello :
      // sinon l'ancien siège encore marqué connecté refuserait le nouveau lien.
      const stale = [...this.links.entries()].filter(([other, id]) => id === player.id && other !== link);
      if (stale.length > 0) {
        for (const [other] of stale) {
          this.links.delete(other);
          try {
            other.close();
          } catch {
            // rien
          }
        }
        this.engine.disconnectHuman(player.id);
      }
      // Lot 22 — un invité qui revient (nouveau PeerJS, même jeton) doit toujours être accepté,
      // même en pleine main : on libère son ancien siège avant de le réinscrire.
      this.engine.disconnectHuman(player.id);
      // Lot 24 — lien spectateur : le joueur entre comme observateur (aucun siège, aucun jeton).
      const res = this.engine.joinOrReconnect(player, msg.watch === true);
      if (!res.ok) {
        this.send(link, { t: 'notice', text: res.error ?? 'Impossible de rejoindre la table.' });
        // Laisse le message de refus (salle pleine, session terminée…) partir avant de fermer.
        globalThis.setTimeout(() => {
          try {
            link.close();
          } catch {
            // rien
          }
        }, 120);
        return;
      }
      const prevId = this.links.get(link);
      if (prevId && prevId !== player.id) this.engine.disconnectHuman(prevId);
      // Un même joueur qui se reconnecte remplace son ancien lien.
      for (const [other, id] of [...this.links.entries()]) {
        if (id === player.id && other !== link) {
          this.links.delete(other);
          other.close();
        }
      }
      this.links.set(link, player.id);
      this.send(link, {
        t: 'welcome',
        you: { id: player.id, name: sanitizePlayerName(player.name), avatar: sanitizeAvatar(player.avatar) },
        hostId: this.engine.hostId,
        state: this.engine.stateFor(player.id),
      });
      this.broadcastState();
      this.opts.onStateChange?.();
      return;
    }
    const playerId = this.links.get(link);
    if (!playerId) return;
    if (msg.t === 'action') {
      const res = this.engine.handleIntent(playerId, msg.action, msg.payload ?? {});
      if (!res.ok) {
        this.send(link, { t: 'notice', text: res.error ?? 'Action refusée.' });
        this.opts.onError?.(res.error ?? 'Action refusée.');
      } else {
        this.broadcastState();
        this.opts.onStateChange?.();
      }
      return;
    }
    if (msg.t === 'guest-chat') {
      const player = this.engine.player(playerId);
      const text = cleanChat(msg.text);
      if (!player || !text) return;
      // Lot 21 — les émotes peuvent être coupées par l'hôte depuis les réglages de table.
      if (msg.kind === 'emote' && !this.engine.acceptsEmotes()) return;
      const message: ChatMessage = {
        id: `${Date.now()}-${++this.chatSeq}`,
        from: { id: player.id, pseudo: player.name, avatar: player.avatar },
        text,
        kind: msg.kind === 'emote' ? 'emote' : 'text',
        at: Date.now(),
      };
      this.opts.onChat?.(message);
      for (const l of this.links.keys()) this.send(l, { t: 'chat', message });
      return;
    }
    if (msg.t === 'ping') this.send(link, { t: 'pong' });
  }

  private handleClose(link: DataLink): void {
    const playerId = this.links.get(link);
    if (!playerId) return;
    this.links.delete(link);
    this.engine.disconnectHuman(playerId, Date.now());
    this.broadcastState();
    this.opts.onStateChange?.();
  }

  broadcastState(): void {
    for (const [link, playerId] of this.links) {
      this.send(link, { t: 'state', state: this.engine.stateFor(playerId) });
    }
  }

  /** Envoie un message de chat de l'hôte à tous les invités. */
  broadcastChat(message: ChatMessage): void {
    for (const link of this.links.keys()) this.send(link, { t: 'chat', message });
  }

  /**
   * Prévient tous les invités que l'hôte part, puis ferme les liens après un
   * court délai pour laisser le message `host-left` partir sur le canal.
   */
  closeAll(reason = 'L’hôte a quitté la table.'): void {
    const links = [...this.links.keys()];
    this.links.clear();
    for (const link of links) this.send(link, { t: 'host-left', reason });
    globalThis.setTimeout(() => {
      for (const link of links) {
        try {
          link.close();
        } catch {
          // rien
        }
      }
    }, 80);
  }
}

export interface GuestSessionOptions {
  me: P2PIdentity;
  /** Lot 24 — lien spectateur (?watch=CODE) : on rejoint la table sans siège ni jetons. */
  watch?: boolean;
  onState: (state: TableState) => void;
  onHostLeft: (reason: string) => void;
  onConnectFailed?: (error: string) => void;
  onChat?: (message: ChatMessage) => void;
  onNotice?: (text: string) => void;
}

export class GuestSession {
  private readonly opts: GuestSessionOptions;
  private link: DataLink | null = null;
  private welcomed = false;
  private closedByMe = false;
  private hostLeftReceived = false;
  /** Dernier refus explicite de l'hôte (salle complète, session terminée…). */
  private lastNotice = '';
  /** Lot 22 — la demande d'invitation (hello) est réémise après le rechargement tant que l'hôte n'a pas répondu. */
  private helloRetryTimer: ReturnType<typeof globalThis.setInterval> | null = null;

  constructor(opts: GuestSessionOptions) {
    this.opts = opts;
    this.me = opts.me;
  }

  me: P2PIdentity;

  get connected(): boolean {
    return this.welcomed;
  }

  updateIdentity(me: P2PIdentity): void {
    this.me = me;
  }

  private stopHelloRetry(): void {
    if (this.helloRetryTimer !== null) {
      globalThis.clearInterval(this.helloRetryTimer);
      this.helloRetryTimer = null;
    }
  }

  attach(link: DataLink): void {
    this.stopHelloRetry();
    this.link = link;
    this.welcomed = false;
    this.closedByMe = false;
    this.hostLeftReceived = false;
    this.lastNotice = '';
    link.onMessage = (raw) => this.handleMessage(raw);
    link.onClose = () => {
      this.stopHelloRetry();
      if (this.closedByMe || this.link !== link) return;
      this.link = null;
      if (this.welcomed && !this.hostLeftReceived) this.opts.onHostLeft('La connexion avec l’hôte a été interrompue.');
      else if (!this.welcomed) this.opts.onConnectFailed?.(this.lastNotice || 'Connexion interrompue avant la réponse de l’hôte.');
    };
    let helloSent = false;
    const hello = () => {
      if (this.closedByMe || helloSent) return;
      helloSent = true;
      link.send(serializeMessage({ t: 'hello', player: this.me, ...(this.opts.watch === true ? { watch: true } : {}) }));
    };
    link.onOpen = hello;
    if (link.open) hello();
    // Lot 22 — si le premier hello s'est perdu (rechargement, chan interrompu), on le réémet.
    let retries = 0;
    this.helloRetryTimer = globalThis.setInterval(() => {
      if (this.closedByMe || this.welcomed || this.link !== link || !link.open) return;
      if (retries >= 5) {
        this.stopHelloRetry();
        return;
      }
      retries += 1;
      link.send(serializeMessage({ t: 'hello', player: this.me, ...(this.opts.watch === true ? { watch: true } : {}) }));
    }, 2200);
  }

  private handleMessage(raw: string): void {
    const msg = parseMessage(raw);
    if (!msg) return;
    if (msg.t === 'welcome') {
      if (!isTableState(msg.state)) return;
      this.welcomed = true;
      this.stopHelloRetry();
      this.me = { ...this.me, ...sanitizeIdentity(msg.you, this.me.id, this.me.name) };
      this.opts.onState(msg.state);
      return;
    }
    if (msg.t === 'state') {
      if (!isTableState(msg.state)) return;
      this.opts.onState(msg.state);
      return;
    }
    if (msg.t === 'chat') {
      this.opts.onChat?.(msg.message);
      return;
    }
    if (msg.t === 'notice') {
      this.lastNotice = msg.text;
      this.opts.onNotice?.(msg.text);
      return;
    }
    if (msg.t === 'host-left') {
      this.hostLeftReceived = true;
      this.stopHelloRetry();
      this.welcomed = false;
      this.opts.onHostLeft(msg.reason ?? 'L’hôte a quitté la table.');
    }
  }

  sendAction(action: string, payload: Record<string, unknown> = {}): { ok: boolean; error?: string } {
    if (!this.link || !this.link.open) return { ok: false, error: 'Connexion à l’hôte indisponible.' };
    this.link.send(serializeMessage({ t: 'action', action, payload }));
    return { ok: true };
  }

  sendChat(text: string, kind: 'text' | 'emote' = 'text'): void {
    if (!this.link || !this.link.open) return;
    this.link.send(serializeMessage({ t: 'guest-chat', text, kind }));
  }

  /** Départ volontaire de l'invité : ne déclenche pas l'alerte « hôte parti ». */
  leave(): void {
    this.closedByMe = true;
    this.stopHelloRetry();
    const link = this.link;
    this.link = null;
    if (link) {
      try {
        link.close();
      } catch {
        // rien
      }
    }
  }
}
