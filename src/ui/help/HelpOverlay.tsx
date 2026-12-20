import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { zoneName } from '../../data/rooms';
import { useGameStore } from '../../game/store';
import { totalRouletteBet } from '../../games/roulette';
import { useTableStore } from '../../games/tableStore';
import { useArcadeStore } from '../../games/arcadeStore';
import { useFortuneWheelStore } from '../../games/fortunewheel/fortuneWheelStore';
import { useGrandTournoiStore } from '../../games/phase26/grandTournoiStore';
import { useHoldemStore } from '../../games/phase19/holdemStore';
import { useTournamentStore } from '../../games/phase19/tournamentStore';
import { useSlotStore } from '../../slots/slotStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import UiIcon from '../icons/UiIcon';
import { buildHelpSteps, roomHelpId, type HelpContext } from './helpContent';
import { useHelpStore } from './helpStore';

function sumRecord(value: unknown): number {
  if (!value || typeof value !== 'object') return 0;
  return Object.values(value as Record<string, unknown>).reduce<number>((sum, v) => sum + (typeof v === 'number' ? v : 0), 0);
}

function baseContext(helpId: string): Partial<HelpContext> {
  const game = useGameStore.getState();
  const table = useTableStore.getState();
  const slot = useSlotStore.getState();
  const arcade = useArcadeStore.getState();
  const wheel = useFortuneWheelStore.getState();
  const grand = useGrandTournoiStore.getState();
  const holdem = useHoldemStore.getState();
  const tour = useTournamentStore.getState();
  const ctx: Partial<HelpContext> = {
    prompt: !!game.prompt,
    room: game.room ?? undefined,
    roomName: game.room ? msg(usePolish.getState().lang, zoneName(game.room as never)) : undefined,
    bjPhase: table.bjRound?.phase ?? 'idle',
    roulettePhase: table.roulettePhase,
    rouletteBet: totalRouletteBet(table.rouletteBets),
    baPhase: table.baPhase,
    crapsPhase: table.crapsPhase,
    crapsPoint: table.crapsPoint,
    pokerPhase: table.pokerHand?.phase ?? 'idle',
    slotPhase: slot.phase,
    wheelSpinning: arcade.wheelSpinning,
    wheelBets: sumRecord(arcade.wheelBets),
    kenoPicks: arcade.kenoPicks.length,
    kenoDrawing: arcade.kenoDrawing,
    sicboRolling: arcade.sicboRolling,
    sicboBets: sumRecord(arcade.sicboBets),
    lotteryPicks: arcade.lotteryPick.length,
    precisionState: arcade.precState,
    fortuneSpinning: wheel.spinning,
    grandPhase: grand.active?.phase ?? 'idle',
    grandActive: !!grand.active && grand.active.phase !== 'finished',
    tourPhase: tour.active?.phase ?? 'idle',
    holdemPhase: holdem.hand?.phase ?? 'idle',
  };
  if (helpId.startsWith('room-') && !ctx.roomName) {
    const room = helpId.slice(5);
    ctx.roomName = msg(usePolish.getState().lang, zoneName(room as never));
  }
  return ctx;
}

function findTarget(selector: string): HTMLElement | null {
  for (const part of selector.split(',')) {
    const el = part.trim();
    if (!el) continue;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(el));
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none') return node;
    }
  }
  return null;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const TIP_W = 320;
const TIP_H = 164;

/** Phase 27 — guide en direct : halo sur l'élément réel + une phrase simple par étape. */
export default function HelpOverlay() {
  const helpId = useHelpStore((s) => s.helpId);
  const stepIndex = useHelpStore((s) => s.step);
  const override = useHelpStore((s) => s.ctx);
  const close = useHelpStore((s) => s.close);
  const go = useHelpStore((s) => s.go);
  const next = useHelpStore((s) => s.next);
  const prev = useHelpStore((s) => s.prev);
  const lang = usePolish((s) => s.lang);
  const [box, setBox] = useState<Box | null>(null);
  const [viewport, setViewport] = useState(() => ({ w: typeof window === 'undefined' ? 1024 : window.innerWidth, h: typeof window === 'undefined' ? 768 : window.innerHeight }));
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  const steps = useMemo(() => {
    if (!helpId) return [];
    const ctx: HelpContext = { lang, ...baseContext(helpId), ...override };
    return buildHelpSteps(helpId, ctx);
  }, [helpId, override, lang]);

  const safeIndex = steps.length ? Math.max(0, Math.min(steps.length - 1, stepIndex)) : 0;
  const current = steps[safeIndex] ?? null;

  useEffect(() => {
    if (helpId && steps.length > 0 && stepIndex > steps.length - 1) go(steps.length - 1);
  }, [helpId, steps.length, stepIndex, go]);

  const measure = useCallback(() => {
    if (!current) {
      setBox(null);
      return;
    }
    const target = findTarget(current.target);
    if (!target) {
      setBox(null);
      return;
    }
    const r = target.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (r.bottom < 8 || r.top > vh - 8 || r.right < 8 || r.left > vw - 8) {
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    }
    const rr = target.getBoundingClientRect();
    const pad = 6;
    // Halo borné au viewport : un tapis large (roulette) ne déborde jamais de l'écran.
    const left = Math.max(4, rr.left - pad);
    const top = Math.max(4, rr.top - pad);
    const right = Math.min(vw - 4, rr.right + pad);
    const bottom = Math.min(vh - 4, rr.bottom + pad);
    setBox({ top, left, width: Math.max(20, right - left), height: Math.max(20, bottom - top) });
    setViewport({ w: vw, h: vh });
  }, [current]);

  useEffect(() => {
    if (!helpId) return;
    const raf = window.requestAnimationFrame(measure);
    const onChange = () => measure();
    window.addEventListener('resize', onChange);
    window.addEventListener('scroll', onChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onChange);
      window.removeEventListener('scroll', onChange, true);
    };
  }, [helpId, measure]);

  // Focus : mémorisé à l'ouverture, rendu à la fermeture ; le bouton croix prend le focus.
  useEffect(() => {
    if (helpId && !wasOpen.current) {
      wasOpen.current = true;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const id = window.setTimeout(() => closeRef.current?.focus(), 0);
      return () => window.clearTimeout(id);
    }
    if (!helpId && wasOpen.current) {
      wasOpen.current = false;
      returnFocus.current?.focus?.();
    }
    return undefined;
  }, [helpId]);

  // Clavier : Échap ferme, flèches précédent / suivant, focus piégé dans la bulle.
  useEffect(() => {
    if (!helpId || !current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        next(steps.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        prev();
      } else if (e.key === 'Tab') {
        const root = document.querySelector<HTMLElement>('[data-help-overlay]');
        const focusables = root ? Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled])')) : [];
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [helpId, current, steps.length, close, next, prev]);

  if (!helpId || !current) return null;

  const vw = viewport.w;
  const vh = viewport.h;
  const tipW = Math.min(TIP_W, vw - 24);
  let tipLeft = 12;
  let tipTop = 12;
  let placement: 'top' | 'bottom' | 'center' = 'center';
  if (box) {
    const cx = box.left + box.width / 2;
    tipLeft = Math.max(12, Math.min(vw - tipW - 12, cx - tipW / 2));
    const below = box.top + box.height + 14;
    const above = box.top - 14 - TIP_H;
    if (below + TIP_H <= vh - 12) {
      tipTop = below;
      placement = 'bottom';
    } else if (above >= 12) {
      tipTop = above;
      placement = 'top';
    } else {
      tipTop = Math.max(12, Math.min(vh - TIP_H - 12, below < vh - TIP_H ? below : above));
    }
  }
  const arrowLeft = box ? Math.max(18, Math.min(tipW - 18, box.left + box.width / 2 - tipLeft)) : tipW / 2;

  return createPortal(
    <div className="help-layer" data-help-overlay data-help-step={safeIndex} data-help-id={helpId}>
      {box && (
        <div
          className="help-halo"
          aria-hidden="true"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      )}
      <section
        className={`help-tip help-tip--${placement}`}
        role="dialog"
        aria-modal="false"
        aria-labelledby="help-tip-title"
        aria-describedby="help-tip-body"
        style={{ top: tipTop, left: tipLeft, width: tipW }}
      >
        {box && <span className="help-tip__arrow" aria-hidden="true" style={{ left: arrowLeft }} />}
        <header className="help-tip__head">
          <span className="help-tip__step">
            {L(lang, 'Étape', 'Step')} {safeIndex + 1}/{steps.length}
          </span>
          <button
            ref={closeRef}
            type="button"
            className="help-tip__close"
            aria-label={L(lang, 'Fermer l’aide', 'Close help')}
            onClick={close}
          >
            <UiIcon name="close" />
          </button>
        </header>
        <h2 id="help-tip-title" className="help-tip__title">{current.title}</h2>
        <p id="help-tip-body" className="help-tip__body">{current.body}</p>
        <footer className="help-tip__foot">
          <button
            type="button"
            className="help-tip__nav"
            aria-label={L(lang, 'Étape précédente', 'Previous step')}
            disabled={safeIndex === 0}
            onClick={prev}
          >
            <UiIcon name="prev" />
          </button>
          <div className="help-tip__dots" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s.id} className={`help-tip__dot${i === safeIndex ? ' is-active' : ''}`} />
            ))}
          </div>
          {safeIndex < steps.length - 1 ? (
            <button type="button" className="help-tip__next" onClick={() => next(steps.length)}>
              {L(lang, 'Suivant', 'Next')}
              <UiIcon name="next" />
            </button>
          ) : (
            <button type="button" className="help-tip__next" onClick={close}>
              {L(lang, 'Compris', 'Got it')}
            </button>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}

export { roomHelpId };
