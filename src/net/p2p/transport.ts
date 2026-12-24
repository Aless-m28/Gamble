/**
 * Phase 45 — transport WebRTC pair à pair.
 * 1. Code de salle court : PeerJS + serveur public gratuit peerjs.com (aucun compte).
 * 2. Repli obligatoire : offre/réponse SDP copiées-collées à la main (code long).
 * Les deux transports exposent le même `DataLink` (canal de données ordonné).
 */
import type { DataConnection, Peer as PeerInstance } from 'peerjs';
import { ICE_SERVERS, decodeInvite, encodeInvite, peerIdForRoom, type InviteKind } from './protocol';

export interface DataLink {
  readonly open: boolean;
  send: (data: string) => void;
  close: () => void;
  onOpen?: () => void;
  onMessage?: (data: string) => void;
  onClose?: () => void;
}

/**
 * Enveloppe commune : met en tampon les messages et l'ouverture tant que le
 * consommateur n'a pas posé ses callbacks (le canal peut s'ouvrir très vite).
 */
class BufferedLink implements DataLink {
  private opened = false;
  private closed = false;
  private queue: string[] = [];
  private _onOpen?: () => void;
  private _onMessage?: (data: string) => void;
  private _onClose?: () => void;
  private readonly sender: (data: string) => void;
  private readonly closer: () => void;

  constructor(sender: (data: string) => void, closer: () => void) {
    this.sender = sender;
    this.closer = closer;
  }

  get open(): boolean {
    return this.opened && !this.closed;
  }

  markOpen(): void {
    if (this.opened || this.closed) return;
    this.opened = true;
    this._onOpen?.();
  }

  push(data: string): void {
    if (this.closed) return;
    if (this._onMessage) this._onMessage(data);
    else this.queue.push(data);
  }

  markClosed(): void {
    if (this.closed) return;
    this.closed = true;
    this._onClose?.();
  }

  set onOpen(fn: (() => void) | undefined) {
    this._onOpen = fn;
    if (fn && this.opened && !this.closed) queueMicrotask(() => fn());
  }
  get onOpen(): (() => void) | undefined {
    return this._onOpen;
  }

  set onMessage(fn: ((data: string) => void) | undefined) {
    this._onMessage = fn;
    if (fn && this.queue.length > 0) {
      const pending = this.queue;
      this.queue = [];
      for (const data of pending) fn(data);
    }
  }
  get onMessage(): ((data: string) => void) | undefined {
    return this._onMessage;
  }

  set onClose(fn: (() => void) | undefined) {
    this._onClose = fn;
  }
  get onClose(): (() => void) | undefined {
    return this._onClose;
  }

  send(data: string): void {
    if (!this.open) return;
    try {
      this.sender(data);
    } catch {
      this.markClosed();
    }
  }

  close(): void {
    if (this.closed) return;
    try {
      this.closer();
    } catch {
      // déjà fermé
    }
    this.markClosed();
  }
}

function wrapDataConnection(conn: DataConnection): DataLink {
  const link = new BufferedLink(
    (data) => conn.send(data),
    () => conn.close(),
  );
  conn.on('open', () => link.markOpen());
  conn.on('data', (data: unknown) => {
    if (typeof data === 'string') link.push(data);
    else if (data && typeof data === 'object') link.push(JSON.stringify(data));
  });
  conn.on('close', () => link.markClosed());
  conn.on('error', () => link.markClosed());
  if (conn.open) link.markOpen();
  return link;
}

function wrapDataChannel(channel: RTCDataChannel): DataLink {
  const link = new BufferedLink(
    (data) => channel.send(data),
    () => channel.close(),
  );
  channel.onopen = () => link.markOpen();
  channel.onmessage = (event: MessageEvent) => {
    if (typeof event.data === 'string') link.push(event.data);
  };
  channel.onclose = () => link.markClosed();
  channel.onerror = () => link.markClosed();
  if (channel.readyState === 'open') link.markOpen();
  return link;
}

// ------------------------------------------------------------------ PEERJS (code court)

export interface PeerHostOptions {
  onLink: (link: DataLink) => void;
  onReady?: () => void;
  onFatal: (error: string) => void;
}

export interface PeerHostHandle {
  close: () => void;
}

function peerErrorMessage(type: string | undefined): string {
  switch (type) {
    case 'peer-unavailable':
      return 'Aucune salle trouvée : salle introuvable, vérifie le code (ou l’hôte a fermé la salle).';
    case 'unavailable-id':
      return 'Ce code de salle est déjà utilisé. Réessaie.';
    case 'browser-incompatible':
      return 'Ce navigateur ne prend pas en charge WebRTC.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'Service de code court injoignable.';
    default:
      return 'Connexion au service de code court impossible.';
  }
}

/**
 * Hôte : ouvre un salon PeerJS public sur l'identifiant dérivé du code court.
 * PeerJS est chargé à la demande (import dynamique) pour ne pas alourdir le
 * premier écran du solo : rien n'est téléchargé tant que le multi n'est pas ouvert.
 */
export function startPeerHost(code: string, opts: PeerHostOptions): PeerHostHandle {
  if (typeof RTCPeerConnection === 'undefined') {
    opts.onFatal('WebRTC indisponible dans ce navigateur.');
    return { close: () => {} };
  }
  let closed = false;
  let ready = false;
  let peer: PeerInstance | null = null;
  let keepAlive: ReturnType<typeof globalThis.setInterval> | null = null;
  const timer = globalThis.setTimeout(() => {
    fail('Le service de code court ne répond pas.');
  }, 14000);

  function stopKeepAlive(): void {
    if (keepAlive !== null) {
      globalThis.clearInterval(keepAlive);
      keepAlive = null;
    }
  }

  function fail(error: string): void {
    if (closed || ready) return;
    closed = true;
    globalThis.clearTimeout(timer);
    stopKeepAlive();
    try {
      peer?.destroy();
    } catch {
      // rien
    }
    opts.onFatal(error);
  }

  void import('peerjs')
    .then(({ Peer }) => {
      if (closed) return;
      const p = new Peer(peerIdForRoom(code), { config: { iceServers: ICE_SERVERS }, debug: 0 });
      peer = p;
      p.on('open', () => {
        if (closed) return;
        ready = true;
        globalThis.clearTimeout(timer);
        // Lot 14 : garde le Peer de l'hôte connecté au service de code court
        // pendant que le lobby attend (sinon l'invité tombe sur un délai dépassé).
        stopKeepAlive();
        keepAlive = globalThis.setInterval(() => {
          if (closed || !peer) return;
          if ((peer as unknown as { disconnected?: boolean }).disconnected) {
            try {
              peer.reconnect();
            } catch {
              // PeerJS retentera au prochain tour
            }
          }
        }, 2500);
        opts.onReady?.();
      });
      p.on('connection', (conn) => {
        if (closed) return;
        opts.onLink(wrapDataConnection(conn));
      });
      p.on('disconnected', () => {
        if (!closed && ready) {
          try {
            p.reconnect();
          } catch {
            // la reconnexion PeerJS échouera proprement plus tard
          }
        }
      });
      p.on('error', (err: { type?: string }) => {
        if (closed) return;
        if (!ready) {
          fail(peerErrorMessage(err.type));
          return;
        }
        // Après l'ouverture, une coupure du service de code court se répare sans tuer le salon.
        if (err.type === 'network' || err.type === 'socket-error' || err.type === 'server-error' || err.type === 'disconnected') {
          try {
            p.reconnect();
          } catch {
            // rien
          }
        }
      });
    })
    .catch(() => fail('Service de code court indisponible.'));

  return {
    close: () => {
      if (closed) return;
      closed = true;
      globalThis.clearTimeout(timer);
      stopKeepAlive();
      try {
        peer?.destroy();
      } catch {
        // rien
      }
    },
  };
}

export interface PeerGuestOptions {
  onLink: (link: DataLink) => void;
  onFatal: (error: string) => void;
  /** Appelé au début de chaque tentative (1 à total). */
  onAttempt?: (attempt: number, total: number) => void;
  /** Lot 14 — 3 essais sur ~45 s par défaut. */
  attempts?: number;
  attemptTimeoutMs?: number;
  retryDelayMs?: number;
}

/**
 * Lot 14 — invité : se connecte via PeerJS public, avec plusieurs tentatives
 * automatiques (nouveau Peer à chaque essai) pour laisser le temps à l'hôte
 * de se reconnecter au service de code court. Un code réellement inconnu
 * (peer-unavailable) échoue tout de suite pour garder le message clair.
 */
export function connectPeerGuest(code: string, opts: PeerGuestOptions): PeerHostHandle {
  if (typeof RTCPeerConnection === 'undefined') {
    opts.onFatal('WebRTC indisponible dans ce navigateur.');
    return { close: () => {} };
  }
  const total = Math.max(1, Math.min(6, Math.trunc(opts.attempts ?? 3)));
  const attemptTimeoutMs = Math.max(2000, Math.min(30000, Math.trunc(opts.attemptTimeoutMs ?? 14000)));
  const retryDelayMs = Math.max(0, Math.min(5000, Math.trunc(opts.retryDelayMs ?? 1500)));
  let closed = false;
  let linked = false;
  let attempt = 0;
  let peer: PeerInstance | null = null;
  let attemptTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let retryTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let lastError = 'Délai dépassé : l’hôte ne répond pas.';
  let mod: typeof import('peerjs') | null = null;

  function clearTimers(): void {
    if (attemptTimer !== null) {
      globalThis.clearTimeout(attemptTimer);
      attemptTimer = null;
    }
    if (retryTimer !== null) {
      globalThis.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function destroyPeer(): void {
    try {
      peer?.destroy();
    } catch {
      // rien
    }
    peer = null;
  }

  function fail(error: string): void {
    if (closed || linked) return;
    closed = true;
    clearTimers();
    destroyPeer();
    opts.onFatal(error);
  }

  function nextAttempt(): void {
    if (closed || linked) return;
    attempt += 1;
    if (attempt > total) {
      fail(`${lastError} (${total} essais sur ${Math.round((total * attemptTimeoutMs + (total - 1) * retryDelayMs) / 1000)} s)`);
      return;
    }
    destroyPeer();
    opts.onAttempt?.(attempt, total);
    if (!mod) {
      fail('Service de code court indisponible.');
      return;
    }
    const p = new mod.Peer({ config: { iceServers: ICE_SERVERS }, debug: 0 });
    peer = p;
    let attemptDone = false;
    const finishAttempt = (error: string | null, fatalNow = false) => {
      if (closed || linked || attemptDone) return;
      attemptDone = true;
      if (attemptTimer !== null) {
        globalThis.clearTimeout(attemptTimer);
        attemptTimer = null;
      }
      if (error) lastError = error;
      destroyPeer();
      if (fatalNow) {
        fail(error ?? lastError);
        return;
      }
      if (closed) return;
      retryTimer = globalThis.setTimeout(() => {
        retryTimer = null;
        nextAttempt();
      }, retryDelayMs);
    };
    attemptTimer = globalThis.setTimeout(() => {
      finishAttempt('Délai dépassé : l’hôte ne répond pas.');
    }, attemptTimeoutMs);
    p.on('open', () => {
      if (closed || linked || attemptDone) return;
      // Lot 22 — sérialisation binaire par défaut : le canal JSON de PeerJS refuse
      // tout message de 16 Ko ou plus (historique des mains, gros état de table),
      // ce qui coupait le lien en cours de partie et bloquait toute reconnexion.
      // Le binaire découpe les gros messages en morceaux et les réassemble.
      const conn = p.connect(peerIdForRoom(code), { reliable: true });
      const link = wrapDataConnection(conn);
      conn.on('open', () => {
        if (closed || linked || attemptDone) return;
        linked = true;
        clearTimers();
        opts.onLink(link);
      });
      conn.on('error', () => {
        if (!linked) finishAttempt('La connexion avec l’hôte a échoué.');
      });
    });
    p.on('error', (err: { type?: string }) => {
      if (linked || attemptDone) return;
      const type = err?.type;
      if (type === 'peer-unavailable') {
        // Code inconnu ou salle fermée : inutile d'attendre 45 s.
        finishAttempt(peerErrorMessage(type), true);
        return;
      }
      finishAttempt(peerErrorMessage(type));
    });
    p.on('disconnected', () => {
      if (!closed && linked) {
        try {
          p.reconnect();
        } catch {
          // rien
        }
      }
    });
  }

  void import('peerjs')
    .then((m) => {
      mod = m;
      if (!closed) nextAttempt();
    })
    .catch(() => fail('Service de code court indisponible.'));

  return {
    close: () => {
      if (closed) return;
      closed = true;
      clearTimers();
      destroyPeer();
    },
  };
}

// ------------------------------------------------------------------ REPLI MANUEL (code long)

type RtcFactory = (config: RTCConfiguration) => RTCPeerConnection;

function defaultRtc(config: RTCConfiguration): RTCPeerConnection {
  return new RTCPeerConnection(config);
}

function waitIceComplete(pc: RTCPeerConnection, timeoutMs = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      globalThis.clearTimeout(timer);
      pc.onicegatheringstatechange = null;
      resolve();
    };
    const timer = globalThis.setTimeout(finish, timeoutMs);
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
  });
}

export interface ManualHostHandle {
  offerCode: string;
  /** Valide la réponse collée par l'hôte ; renvoie le lien dont l'ouverture arrive ensuite. */
  acceptAnswer: (raw: string) => Promise<DataLink>;
  close: () => void;
}

/**
 * Hôte en repli manuel : crée une offre SDP complète (candidats ICE inclus).
 * Le lien est résolu quand l'hôte colle la réponse de son pote.
 */
export async function createManualHost(rtc: RtcFactory = defaultRtc): Promise<ManualHostHandle> {
  if (rtc === defaultRtc && typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC indisponible dans ce navigateur.');
  const pc = rtc({ iceServers: ICE_SERVERS });
  const channel = pc.createDataChannel('royale45', { ordered: true });
  const link = wrapDataChannel(channel);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitIceComplete(pc);
  const sdp = pc.localDescription?.sdp ?? offer.sdp ?? '';
  if (!sdp) {
    try {
      pc.close();
    } catch {
      // rien
    }
    throw new Error('Impossible de créer le code d’invitation.');
  }
  const offerCode = encodeInvite('offer', sdp);
  let accepted = false;
  return {
    offerCode,
    acceptAnswer: async (raw: string) => {
      if (accepted) throw new Error('Cette invitation a déjà été utilisée.');
      const decoded = decodeInvite(raw);
      if (!decoded.ok) throw new Error(decoded.error);
      if (decoded.kind !== 'answer') throw new Error('Colle le code de réponse envoyé par ton pote (pas le code d’invitation).');
      await pc.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
      accepted = true;
      return link;
    },
    close: () => {
      try {
        link.close();
      } catch {
        // rien
      }
      try {
        pc.close();
      } catch {
        // rien
      }
    },
  };
}

export interface ManualGuestHandle {
  answerCode: string;
  /** Se résout quand le canal de données s'ouvre (après validation de la réponse par l'hôte). */
  link: Promise<DataLink>;
  close: () => void;
}

/** Invité en repli manuel : accepte l'offre de l'hôte et produit le code de réponse. */
export async function joinManualOffer(offerCodeRaw: string, rtc: RtcFactory = defaultRtc): Promise<ManualGuestHandle> {
  if (rtc === defaultRtc && typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC indisponible dans ce navigateur.');
  const decoded = decodeInvite(offerCodeRaw);
  if (!decoded.ok) throw new Error(decoded.error);
  if (decoded.kind !== 'offer') throw new Error('Colle le code d’invitation long envoyé par l’hôte (pas un code de réponse).');
  const pc = rtc({ iceServers: ICE_SERVERS });
  let resolveLink!: (link: DataLink) => void;
  let rejectLink!: (error: Error) => void;
  const linkPromise = new Promise<DataLink>((resolve, reject) => {
    resolveLink = resolve;
    rejectLink = reject;
  });
  let resolved = false;
  pc.ondatachannel = (event) => {
    const link = wrapDataChannel(event.channel);
    if (!resolved) {
      resolved = true;
      resolveLink(link);
    }
  };
  let answerCode = '';
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIceComplete(pc);
    const sdp = pc.localDescription?.sdp ?? answer.sdp ?? '';
    if (!sdp) throw new Error('Impossible de créer le code de réponse.');
    answerCode = encodeInvite('answer', sdp);
  } catch (err) {
    try {
      pc.close();
    } catch {
      // rien
    }
    const error = err instanceof Error ? err : new Error('Négociation impossible.');
    if (!resolved) {
      resolved = true;
      rejectLink(error);
    }
    throw error;
  }
  return {
    answerCode,
    link: linkPromise,
    close: () => {
      try {
        pc.close();
      } catch {
        // rien
      }
      if (!resolved) {
        resolved = true;
        rejectLink(new Error('Connexion annulée.'));
      }
    },
  };
}

export type { InviteKind };
