import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Lot 15 — disposition des étiquettes de siège dans la scène 3D.
 * Les étiquettes d'adversaires sont rangées en rangées sous le HUD, avec la
 * largeur réelle mesurée : dès qu'une étiquette ne tient plus sur la rangée,
 * elle passe à la suivante. Aucune étiquette ne se chevauche, ne sort du cadre
 * et ne remonte sous les boutons du HUD. L'étiquette du joueur local reste en
 * bas à gauche, décalée si elle touche une autre étiquette.
 */
export interface SeatLabelInput {
  slot: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SeatLabelPosition {
  slot: number;
  x: number;
  y: number;
}

export interface SeatLabelBounds {
  width: number;
  height: number;
  /** Bord bas du HUD : les étiquettes commencent sous cette limite. */
  top: number;
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  gap: number,
): boolean {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
}

export function packSeatLabels(labels: readonly SeatLabelInput[], bounds: SeatLabelBounds): SeatLabelPosition[] {
  const W = Math.max(1, bounds.width);
  const H = Math.max(1, bounds.height);
  if (labels.length === 0) return [];
  const margin = Math.max(4, Math.round(W * 0.012));
  const compact = W < 520 || H < 380;
  const gap = compact ? 3 : 6;
  const top = Math.max(0, bounds.top);
  const availW = Math.max(1, W - margin * 2);
  const out: SeatLabelPosition[] = [];
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];

  const local = labels.find((l) => l.slot === 0);
  const opp = labels.filter((l) => l.slot !== 0 && l.slot > 0);

  // Range les adversaires en rangées centrées, de gauche à droite dans l'ordre reçu.
  const rows: SeatLabelInput[][] = [];
  let row: SeatLabelInput[] = [];
  let rowW = 0;
  for (const l of opp) {
    const add = row.length === 0 ? l.w : rowW + gap + l.w;
    if (row.length > 0 && add > availW) {
      rows.push(row);
      row = [l];
      rowW = l.w;
    } else {
      row.push(l);
      rowW = add;
    }
  }
  if (row.length > 0) rows.push(row);

  let yEdge = top;
  for (const r of rows) {
    const rowH = Math.max(...r.map((l) => l.h));
    const total = r.reduce((sum, l) => sum + l.w, 0) + gap * (r.length - 1);
    const free = Math.max(0, availW - total);
    const step = r.length > 1 ? gap + free / (r.length + 1) : 0;
    let xLeft = r.length > 1 ? margin + step : margin + free / 2;
    const cy = Math.min(H - margin - rowH / 2, Math.max(top + rowH / 2, yEdge + rowH / 2));
    for (const l of r) {
      const cx = Math.min(W - margin - l.w / 2, Math.max(margin + l.w / 2, xLeft + l.w / 2));
      out.push({ slot: l.slot, x: Math.round(cx), y: Math.round(cy) });
      placed.push({ x: cx, y: cy, w: l.w, h: l.h });
      xLeft += l.w + step;
    }
    yEdge = cy + rowH / 2 + gap;
  }

  if (local) {
    const minX = margin + local.w / 2;
    const maxX = W - margin - local.w / 2;
    const minY = top + local.h / 2;
    const maxY = H - margin - local.h / 2;
    let x = Math.min(maxX, Math.max(minX, local.x));
    let y = Math.min(maxY, Math.max(minY, local.y));
    // Si l'étiquette locale touche une rangée du haut, on la remonte par pas
    // d'une hauteur, puis on essaie les côtés si la place manque.
    const candidatesX = [x, minX, maxX, minX + (maxX - minX) * 0.25, minX + (maxX - minX) * 0.75];
    let found = false;
    for (let yi = 0; yi <= 8 && !found; yi++) {
      const cy = Math.max(minY, y - yi * (local.h + gap));
      for (const cx of candidatesX) {
        const box = { x: Math.min(maxX, Math.max(minX, cx)), y: cy, w: local.w, h: local.h };
        if (!placed.some((p) => overlaps(box, p, 0))) {
          x = box.x;
          y = box.y;
          found = true;
          break;
        }
      }
      if (cy <= minY + 0.01) break;
    }
    out.unshift({ slot: 0, x: Math.round(x), y: Math.round(y) });
  }

  return out;
}

/**
 * Mesure les étiquettes rendues dans la scène puis applique la disposition
 * anti-chevauchement. `anchors` vient de la scène 3D (ordre : joueur local,
 * puis adversaires). Retombe sur les ancres brutes tant que le DOM n'est pas prêt.
 */
export function useSeatLabelPositions(
  anchors: ReadonlyArray<{ slot: number; x: number; y: number }>,
  stageRef: RefObject<HTMLElement | null>,
  hudRef: RefObject<HTMLElement | null>,
): Record<number, { x: number; y: number }> {
  const [positions, setPositions] = useState<Record<number, { x: number; y: number }>>({});
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || anchors.length === 0) return;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (W < 2 || H < 2) return;
    const hud = hudRef.current;
    const hudTop = hud ? Math.ceil(hud.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) : 40;
    const inputs: SeatLabelInput[] = anchors.map((a) => {
      const el = stage.querySelector<HTMLElement>(`[data-seat-label="${a.slot}"]`);
      const fallbackW = a.slot === 0 ? Math.min(190, W * 0.31) : Math.min(190, W * (W < 520 ? 0.27 : 0.31));
      const fallbackH = W < 520 ? 28 : 30;
      return {
        slot: a.slot,
        x: a.x,
        y: a.y,
        w: el ? Math.ceil(el.offsetWidth) : Math.ceil(fallbackW),
        h: el ? Math.ceil(el.offsetHeight) : fallbackH,
      };
    });
    const packed = packSeatLabels(inputs, { width: W, height: H, top: hudTop + (W < 520 ? 4 : 6) });
    const next: Record<number, { x: number; y: number }> = {};
    for (const p of packed) next[p.slot] = { x: p.x, y: p.y };
    setPositions((prev) => {
      const same =
        Object.keys(next).length === Object.keys(prev).length &&
        Object.keys(next).every((k) => prev[Number(k)]?.x === next[Number(k)]!.x && prev[Number(k)]?.y === next[Number(k)]!.y);
      return same ? prev : next;
    });
  });
  return positions;
}
