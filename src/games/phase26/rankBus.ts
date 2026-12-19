/**
 * Bus minimal entre la banque (mises) et le rang du joueur, pour éviter un
 * import circulaire bank <-> rankStore.
 */
type WagerHandler = (stake: number) => void;

let handler: WagerHandler | null = null;

export function setWagerHandler(next: WagerHandler | null): void {
  handler = next;
}

export function emitWager(stake: number): void {
  if (stake > 0) handler?.(stake);
}
