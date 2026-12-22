import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { getCurrentGame } from '../game/engineBridge';
import { pinchZoomDelta } from '../game/input/zoom';
import { useGameStore } from '../game/store';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

const JOYSTICK_RADIUS = 54;

/**
 * Contrôles tactiles : joystick virtuel (bas gauche), zone de regard (droite),
 * bouton d'interaction contextuel et bouton pause.
 */
export default function TouchControls() {
  const input = getCurrentGame()?.input;
  const prompt = useGameStore((s) => s.prompt);
  const lang = usePolish((s) => s.lang);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyPointer = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointer = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  /** Phase 41 — doigts actifs sur la zone de regard (1 doigt = rotation, 2 doigts = pincement/zoom). */
  const lookPointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchLast = useRef<number | null>(null);

  const onJoyDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (joyPointer.current !== null) return;
    joyPointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(e.clientX, e.clientY);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyOrigin.current.x;
    const dy = clientY - joyOrigin.current.y;
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, JOYSTICK_RADIUS);
    const nx = len > 0 ? (dx / len) * clamped : 0;
    const ny = len > 0 ? (dy / len) * clamped : 0;
    setKnob({ x: nx, y: ny });
    input?.setJoystick(nx / JOYSTICK_RADIUS, -ny / JOYSTICK_RADIUS);
  };

  const onJoyMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointer.current) return;
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointer.current) return;
    joyPointer.current = null;
    setKnob({ x: 0, y: 0 });
    input?.setJoystick(0, 0);
  };

  const onLookDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (lookPointers.current.size >= 2) {
      // Deux doigts posés : on passe en mode pincement (plus de rotation).
      const pts = [...lookPointers.current.values()];
      pinchLast.current = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      lookPointer.current = null;
      return;
    }
    lookPointer.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const onLookMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const tracked = lookPointers.current.get(e.pointerId);
    if (!tracked) return;
    tracked.x = e.clientX;
    tracked.y = e.clientY;
    if (lookPointers.current.size >= 2) {
      const pts = [...lookPointers.current.values()];
      const distance = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      if (pinchLast.current !== null) {
        const delta = pinchZoomDelta(pinchLast.current, distance);
        if (delta !== 0) input?.addZoom(delta);
      }
      pinchLast.current = distance;
      return;
    }
    if (e.pointerId !== lookPointer.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    input?.addTouchLook(dx, dy);
  };

  const onLookUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    lookPointers.current.delete(e.pointerId);
    if (lookPointers.current.size < 2) pinchLast.current = null;
    if (e.pointerId === lookPointer.current) {
      lookPointer.current = null;
      // S'il reste un doigt posé, la rotation reprend sans saut de caméra.
      const rest = [...lookPointers.current.entries()][0];
      if (rest) {
        lookPointer.current = rest[0];
        lookLast.current = { x: rest[1].x, y: rest[1].y };
      }
    }
  };

  return (
    <div className="touch">
      <div
        className="touch__look"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        aria-hidden="true"
      />
      <div
        className="touch__joystick"
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        aria-label={L(lang, 'Joystick de déplacement', 'Movement joystick')}
        role="application"
      >
        <div className="touch__joystick-ring" />
        <div
          className="touch__joystick-knob"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>

      <button
        type="button"
        className="touch__pause"
        aria-label={L(lang, 'Menu pause', 'Pause menu')}
        onPointerDown={(e) => {
          e.stopPropagation();
          useGameStore.getState().setPaused(true);
        }}
      >
        II
      </button>

      {prompt && (
        <button
          type="button"
          className="touch__interact"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            input?.triggerInteract();
          }}
        >
          <span className="touch__interact-icon">✦</span>
          <span className="touch__interact-label">{L(lang, 'Interagir', 'Interact')}</span>
        </button>
      )}
    </div>
  );
}
