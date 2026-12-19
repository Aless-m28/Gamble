/**
 * Cache de construction des salles : chaque salle n'est construite qu'UNE fois,
 * puis réutilisée à chaque entrée (on ne fait qu'afficher/masquer son groupe).
 * Sert aussi de compteur de diagnostic (nombre de constructions par salle).
 */
export class RoomBuildCache<T> {
  private readonly entries = new Map<string, T>();
  private readonly counts = new Map<string, number>();

  /** Renvoie l'entrée en cache, ou la construit une seule fois avec `build`. */
  getOrBuild(id: string, build: () => T): T {
    const existing = this.entries.get(id);
    if (existing !== undefined) return existing;
    const value = build();
    this.entries.set(id, value);
    this.counts.set(id, (this.counts.get(id) ?? 0) + 1);
    return value;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  /** Nombre de constructions effectuées pour une salle (0 ou 1). */
  buildCount(id: string): number {
    return this.counts.get(id) ?? 0;
  }

  /** Nombre d'entrées en cache. */
  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
    this.counts.clear();
  }
}
