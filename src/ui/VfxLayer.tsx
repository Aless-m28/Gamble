import { useEffect, useMemo, useRef } from 'react';
import { buildBurst, flashFor, floatLabel } from '../vfx/particles';
import { useVfx } from '../vfx/vfxStore';
import { msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

function isMobile(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Couche d'effets visuels (Phase 7) : confettis, pièces, étoiles, flash et texte
 * flottant, rendus en CSS (transform/opacity) et recyclés automatiquement.
 */
export default function VfxLayer() {
  const events = useVfx((s) => s.events);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (events.length === 0) return;
    const pending = events.map((e) => {
      const remaining = Math.max(200, 1600 - (Date.now() - e.at));
      return window.setTimeout(() => useVfx.getState().dismiss(e.id), remaining);
    });
    timers.current = pending;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, [events]);

  const latest = events[events.length - 1];

  if (!latest) return null;

  return (
    <div className="vfx-layer" aria-hidden="true">
      {events.map((e) => (
        <VfxEventView key={e.id} kind={e.kind} amount={e.amount} eventKey={e.id} />
      ))}
    </div>
  );
}

function VfxEventView({ kind, amount, eventKey }: { kind: Parameters<typeof buildBurst>[0]; amount?: number; eventKey: number }) {
  const lang = usePolish((s) => s.lang);
  const mobile = useMemo(() => isMobile(), []);
  const particles = useMemo(() => buildBurst(kind, { mobile, seed: eventKey * 2654435761 }), [kind, mobile, eventKey]);
  const rawLabel = floatLabel(kind, amount);
  const label = rawLabel ? msg(lang, rawLabel) : null;
  const flash = flashFor(kind);
  return (
    <div className={`vfx-event vfx-event--${kind}`}>
      {flash !== 'none' && <div className={`vfx-flash vfx-flash--${flash}`} />}
      {label && <div className={`vfx-float${kind === 'jackpot' ? ' is-jackpot' : ''}`}>{label}</div>}
      {particles.map((p, i) => (
        <span
          key={i}
          className={`vfx-p vfx-p--${p.shape}`}
          style={{
            ['--dx' as string]: `${p.dx}vw`,
            ['--dy' as string]: `${p.dy}vh`,
            ['--rot' as string]: `${p.rot}deg`,
            ['--sc' as string]: p.scale,
            background: p.shape === 'spark' || p.shape === 'star' ? undefined : p.color,
            color: p.shape === 'spark' || p.shape === 'star' ? p.color : undefined,
            animationDelay: `${p.delay}ms`,
            animationDuration: `${p.duration}ms`,
          }}
        />
      ))}
    </div>
  );
}
