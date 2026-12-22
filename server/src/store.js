import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ensureProg, publicProg, AVATARS, FREE_AVATARS, PSEUDO_RE, START_BALANCE as PROG_START } from './progression.js';

export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const START_BALANCE = PROG_START;
export { AVATARS };
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const PASSWORD_ERROR = 'Mot de passe invalide : 6 à 128 caractères.';

/** Empreinte scrypt salée (jamais stockée en clair). */
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { hash: crypto.scryptSync(String(password), salt, 64).toString('hex'), salt };
}

/** Vérification à temps constant du mot de passe d'un compte. */
export function verifyPassword(user, password) {
  if (!user || !user.passHash || !user.passSalt || typeof password !== 'string') return false;
  const expected = Buffer.from(user.passHash, 'hex');
  const actual = crypto.scryptSync(password, user.passSalt, expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/**
 * Stockage serveur des comptes dans un fichier JSON (écriture atomique).
 * Aucune dépendance native : fiable sur toutes les plateformes et facile à tester.
 */
export class Store {
  constructor(file) {
    this.file = file;
    this.data = { version: 1, users: {}, tokens: {}, tokenExpiry: {} };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && parsed.users && parsed.tokens) {
          this.data = parsed;
          if (!this.data.tokenExpiry || typeof this.data.tokenExpiry !== 'object') this.data.tokenExpiry = {};
          this.pruneTokens();
        }
      }
    } catch (err) {
      console.error('Base illisible, sauvegarde de secours et réinitialisation', err);
      try {
        fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      } catch {
        // fichier absent : rien à sauvegarder
      }
      this.data = { version: 1, users: {}, tokens: {}, tokenExpiry: {} };
    }
  }

  /** Supprime les jetons expirés (et leurs métadonnées) pour borner la base. */
  pruneTokens(now = Date.now()) {
    const expiry = this.data.tokenExpiry ?? {};
    for (const [token, exp] of Object.entries(expiry)) {
      if (Number.isFinite(exp) && exp <= now) {
        delete expiry[token];
        delete this.data.tokens[token];
      }
    }
    for (const token of Object.keys(this.data.tokens)) {
      if (!Object.hasOwn(expiry, token)) continue;
      if (!Number.isFinite(expiry[token])) delete expiry[token];
    }
  }

  /** Révoque un jeton (déconnexion explicite de cet appareil). */
  revokeToken(token) {
    if (typeof token !== 'string') return false;
    let found = false;
    if (Object.hasOwn(this.data.tokens, token)) { delete this.data.tokens[token]; found = true; }
    if (this.data.tokenExpiry && Object.hasOwn(this.data.tokenExpiry, token)) { delete this.data.tokenExpiry[token]; found = true; }
    if (found) this.save();
    return found;
  }

  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  /** Émet un nouveau jeton de session (valable 30 jours) sans invalider les autres appareils. */
  issueToken(user) {
    const now = Date.now();
    this.pruneTokens(now);
    const token = crypto.randomBytes(24).toString('hex');
    this.data.tokens[token] = user.id;
    if (!this.data.tokenExpiry) this.data.tokenExpiry = {};
    this.data.tokenExpiry[token] = now + TOKEN_TTL_MS;
    user.token = token;
    return token;
  }

  /**
   * Crée un compte (pseudo + avatar + mot de passe facultatif pour les tests unitaires).
   * Refuse un pseudo déjà pris. Le mot de passe est stocké haché (scrypt + sel).
   */
  createUser(pseudoRaw, avatarRaw, now = Date.now(), passwordRaw = undefined) {
    const pseudo = typeof pseudoRaw === 'string' ? pseudoRaw.trim() : '';
    if (!PSEUDO_RE.test(pseudo)) {
      return { ok: false, error: 'Pseudo invalide : 2 à 16 lettres, chiffres, espaces, . _ -' };
    }
    const hasPassword = passwordRaw !== undefined && passwordRaw !== null;
    if (hasPassword && (typeof passwordRaw !== 'string' || passwordRaw.length < PASSWORD_MIN || passwordRaw.length > PASSWORD_MAX)) {
      return { ok: false, error: PASSWORD_ERROR };
    }
    const lower = pseudo.toLowerCase();
    for (const u of Object.values(this.data.users)) {
      if (u.pseudo.toLowerCase() === lower) return { ok: false, error: 'Ce pseudo est déjà utilisé. Choisissez-en un autre.' };
    }
    // À l'inscription, seuls les avatars gratuits sont proposés (les avatars premium s'achètent en boutique).
    const avatar = typeof avatarRaw === 'string' && AVATARS.includes(avatarRaw) && FREE_AVATARS.includes(avatarRaw)
      ? avatarRaw
      : FREE_AVATARS[Object.keys(this.data.users).length % FREE_AVATARS.length];
    const id = `u_${crypto.randomBytes(6).toString('hex')}`;
    const user = { id, pseudo, avatar, level: 1, balance: START_BALANCE, createdAt: now, lastSeen: now };
    if (hasPassword) {
      const { hash, salt } = hashPassword(passwordRaw);
      user.passHash = hash;
      user.passSalt = salt;
    }
    const token = this.issueToken(user);
    ensureProg(user, now);
    user.prog.equipped.avatar = avatar;
    this.data.users[id] = user;
    this.save();
    return { ok: true, user };
  }

  /** Connexion par pseudo + mot de passe : émet un nouveau jeton pour cet appareil. */
  authenticate(pseudoRaw, passwordRaw) {
    const generic = { ok: false, error: 'Pseudo ou mot de passe incorrect.' };
    if (typeof pseudoRaw !== 'string' || typeof passwordRaw !== 'string' || passwordRaw.length > PASSWORD_MAX) {
      hashPassword(String(passwordRaw ?? ''), 'dummy-salt-royale');
      return generic;
    }
    const lower = pseudoRaw.trim().toLowerCase();
    const user = Object.values(this.data.users).find((u) => u.pseudo.toLowerCase() === lower) ?? null;
    if (!user || !user.passHash || !user.passSalt) {
      hashPassword(passwordRaw, 'dummy-salt-royale');
      return generic;
    }
    if (!verifyPassword(user, passwordRaw)) return generic;
    user.lastSeen = Date.now();
    const token = this.issueToken(user);
    this.save();
    return { ok: true, user, token };
  }

  /** Retrouve un compte par jeton de session (les jetons expirés sont refusés et purgés). */
  findByToken(token) {
    if (typeof token !== 'string' || token.length < 16) return null;
    const exp = this.data.tokenExpiry?.[token];
    if (Number.isFinite(exp) && exp <= Date.now()) {
      delete this.data.tokenExpiry[token];
      delete this.data.tokens[token];
      return null;
    }
    const id = Object.hasOwn(this.data.tokens, token) ? this.data.tokens[token] : null;
    return id ? this.data.users[id] ?? null : null;
  }

  getUser(id) {
    return this.data.users[id] ?? null;
  }

  /** Crédite ou débite un compte ; refuse si le solde deviendrait négatif. */
  changeBalance(userId, delta, now = Date.now()) {
    const user = this.data.users[userId];
    if (!user) return { ok: false, error: 'Compte inconnu.' };
    const next = Math.round((user.balance + delta) * 100) / 100;
    if (!Number.isFinite(next) || next < 0) return { ok: false, error: 'Solde insuffisant.' };
    user.balance = next;
    user.lastSeen = now;
    this.save();
    return { ok: true, balance: next };
  }

  touch(userId, now = Date.now()) {
    const user = this.data.users[userId];
    if (user) {
      user.lastSeen = now;
      this.save();
    }
  }

  /** Modifie le pseudo et/ou l'avatar (validés serveur ; avatar possédé uniquement). */
  updateProfile(userId, { pseudo, avatar } = {}) {
    const user = this.data.users[userId];
    if (!user) return { ok: false, error: 'Compte inconnu.' };
    if (pseudo !== undefined) {
      const clean = typeof pseudo === 'string' ? pseudo.trim() : '';
      if (!PSEUDO_RE.test(clean)) return { ok: false, error: 'Pseudo invalide : 2 à 16 lettres, chiffres, espaces, . _ -' };
      const lower = clean.toLowerCase();
      for (const u of Object.values(this.data.users)) {
        if (u.id !== userId && u.pseudo.toLowerCase() === lower) return { ok: false, error: 'Ce pseudo est déjà utilisé. Choisissez-en un autre.' };
      }
      user.pseudo = clean;
    }
    if (avatar !== undefined) {
      const prog = ensureProg(user);
      const owned = FREE_AVATARS.includes(avatar) || prog.inventory.includes(`avatar-${avatar}`) || (prog.mirror?.inventory ?? []).includes(`avatar-${avatar}`);
      if (!AVATARS.includes(avatar) || !owned) return { ok: false, error: 'Avatar non possédé.' };
      user.avatar = avatar;
      prog.equipped.avatar = avatar;
    }
    this.save();
    return { ok: true, user };
  }

  publicProfile(user) {
    const pp = publicProg(user);
    return {
      id: user.id, pseudo: user.pseudo, avatar: user.avatar, level: pp.level, balance: user.balance,
      xp: pp.xp, serverXp: pp.serverXp, title: pp.title, titleId: pp.titleId, frame: pp.frame, color: pp.color,
      badges: pp.badges, achievements: pp.achievements, history: pp.history, victory: pp.victory, table: pp.table,
      soloLinked: !!ensureProg(user).soloLinked,
      mirror: pp.mirror, mirrorSynced: pp.mirrorSynced, inventory: pp.inventory, equipped: pp.equipped,
    };
  }
}
