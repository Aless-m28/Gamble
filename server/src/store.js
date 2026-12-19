import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ensureProg, publicProg, AVATARS, FREE_AVATARS, PSEUDO_RE, START_BALANCE as PROG_START } from './progression.js';

export const START_BALANCE = PROG_START;
export { AVATARS };

/**
 * Stockage serveur des comptes dans un fichier JSON (écriture atomique).
 * Aucune dépendance native : fiable sur toutes les plateformes et facile à tester.
 */
export class Store {
  constructor(file) {
    this.file = file;
    this.data = { version: 1, users: {}, tokens: {} };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && parsed.users && parsed.tokens) this.data = parsed;
      }
    } catch (err) {
      console.error('Base illisible, sauvegarde de secours et réinitialisation', err);
      try {
        fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      } catch {
        // fichier absent : rien à sauvegarder
      }
      this.data = { version: 1, users: {}, tokens: {} };
    }
  }

  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  /** Crée un compte (pseudo + avatar). Refuse un pseudo déjà pris. */
  createUser(pseudoRaw, avatarRaw, now = Date.now()) {
    const pseudo = typeof pseudoRaw === 'string' ? pseudoRaw.trim() : '';
    if (!PSEUDO_RE.test(pseudo)) {
      return { ok: false, error: 'Pseudo invalide : 2 à 16 lettres, chiffres, espaces, . _ -' };
    }
    const lower = pseudo.toLowerCase();
    for (const u of Object.values(this.data.users)) {
      if (u.pseudo.toLowerCase() === lower) return { ok: false, error: 'Ce pseudo est déjà utilisé. Choisissez-en un autre.' };
    }
    const avatar = AVATARS.includes(avatarRaw) ? avatarRaw : AVATARS[Object.keys(this.data.users).length % AVATARS.length];
    const id = `u_${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(24).toString('hex');
    const user = { id, pseudo, avatar, level: 1, balance: START_BALANCE, token, createdAt: now, lastSeen: now };
    ensureProg(user, now);
    user.prog.equipped.avatar = avatar;
    this.data.users[id] = user;
    this.data.tokens[token] = id;
    this.save();
    return { ok: true, user };
  }

  /** Retrouve un compte par jeton de session. */
  findByToken(token) {
    if (typeof token !== 'string' || token.length < 16) return null;
    const id = this.data.tokens[token];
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
    };
  }
}
