import { Spherical, Vector3 } from "three";

/** What you have changed about a level's own camera shot: how close, how far turned, and where you have moved to. */
export interface View { zoom: number; turn: number; tilt: number; pan: Vector3; /** True while a finger or button is down, so the camera follows at once. */ held: boolean }
export const newView = (): View => ({ zoom: 1, turn: 0, tilt: 0, pan: new Vector3(), held: false });
export function resetView(v: View) { v.zoom = 1; v.turn = 0; v.tilt = 0; v.pan.set(0, 0, 0); }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const zoomView = (v: View, by: number) => { v.zoom = clamp(v.zoom * by, 0.3, 1.8); };

const _s = new Spherical(), _o = new Vector3();
/** Writes where the camera should stand and what it should look at: the level's shot with your changes on top. */
export function applyView(v: View, pos: Vector3, target: Vector3) {
  _s.setFromVector3(_o.copy(pos).sub(target));
  _s.radius *= v.zoom; _s.theta += v.turn; _s.phi = clamp(_s.phi + v.tilt, 0.15, 1.45);
  target.add(v.pan);
  pos.setFromSpherical(_s).add(target);
  pos.y = Math.max(0.35, pos.y);
}

/** Pixels a press may wander and still count as a click. */
const SLOP = 5;
/**
 * Mouse, trackpad and touch on the scene: wheel or pinch zooms, drag turns, Shift-drag, right-drag or two fingers move.
 * A drag never counts as a click on whatever it started over. Turning is limited so you stay in front of the back wall.
 */
export function attachControls(host: HTMLElement, v: View) {
  const at = new Map<number, { x: number; y: number }>();
  let travelled = 0, dragged = false;
  const pan = (dx: number, dy: number) => {
    const k = 0.012 * v.zoom;
    v.pan.x = clamp(v.pan.x - dx * k * Math.cos(v.turn), -6, 6);
    v.pan.z = clamp(v.pan.z + dx * k * Math.sin(v.turn) - dy * k, -4, 4);
  };
  const wheel = (e: WheelEvent) => { e.preventDefault(); zoomView(v, Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012))); };
  const down = (e: PointerEvent) => { if (!at.size) { travelled = 0; dragged = false; } at.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const move = (e: PointerEvent) => {
    const was = at.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled > SLOP) { dragged = true; v.held = true; }
    if (at.size === 2) {
      const [, other] = [...at].find(([id]) => id !== e.pointerId)!;
      const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) zoomView(v, before / after);
      pan(dx / 2, dy / 2);
    } else if (dragged) {
      if (e.shiftKey || e.buttons === 2 || e.buttons === 4) pan(dx, dy);
      else { v.turn = clamp(v.turn - dx * 0.006, -1.15, 1.15); v.tilt = clamp(v.tilt - dy * 0.005, -1, 0.7); }
    }
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent) => { at.delete(e.pointerId); if (!at.size) v.held = false; };
  // Caught on the way down, before the scene or a label hears it.
  const click = (e: MouseEvent) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } };
  const menu = (e: Event) => e.preventDefault();
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  host.addEventListener("click", click, true);
  host.addEventListener("contextmenu", menu);
  return () => {
    host.removeEventListener("wheel", wheel); host.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); host.removeEventListener("click", click, true); host.removeEventListener("contextmenu", menu);
  };
}
