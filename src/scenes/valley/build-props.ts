import type { Mason, Mat } from "./build-mason";

type V = readonly [number, number, number];
const FLAT: V = [Math.PI / 2, 0, 0], ALONG: V = [0, 0, Math.PI / 2];

function wheel(k: Mason, x: number, z: number, r = 0.33, w = 0.22) {
  k.cyl("rubber", r, r, w, [x, r, z], FLAT, 14).cyl("steel", r * 0.55, r * 0.55, w + 0.02, [x, r, z], FLAT, 10);
}
/** Tractor and cab front, facing +X. Origin under the rear of the cab. */
function cab(k: Mason, x: number, body: Mat) {
  k.prism(body, [[0, 0.5], [1.25, 0.5], [1.3, 1.15], [1.12, 2.05], [0.95, 2.12], [0, 2.12]], 1.62, [x, 0, 0]);
  k.box("windscreen", [0.05, 0.7, 1.42], [x + 1.222, 1.6, 0], 0.01, [0, 0, 0.197]).box("dark", [0.06, 0.34, 1.3], [x + 1.3, 0.86, 0], 0.01);
  for (const s of [-1, 1]) {
    k.box("windscreen", [0.62, 0.52, 0.05], [x + 0.7, 1.64, s * 0.8], 0.01).box("lamp", [0.04, 0.12, 0.26], [x + 1.31, 0.64, s * 0.6], 0.01).box("dark", [0.1, 0.36, 0.14], [x + 1.16, 1.66, s * 0.95], 0.02);
    wheel(k, x + 0.72, s * 0.72);
  }
  k.box("dark", [1.4, 0.18, 1.5], [x + 0.62, 0.42, 0], 0.03).prism(body, [[0.05, 2.12], [0.95, 2.12], [0.3, 2.45], [0.05, 2.45]], 1.5, [x, 0, 0]);
}
/** Rigid box truck, 5.4 long, nose towards +X and rear doors at x = -2.7. */
export function boxTruck(k: Mason, body: Mat = "accent") {
  k.box("truckBox", [3.8, 1.75, 1.75], [-0.75, 1.62, 0], 0.04).box("dark", [5, 0.14, 0.9], [-0.1, 0.62, 0], 0.02).box("steel", [3.84, 0.06, 1.79], [-0.75, 0.76, 0], 0.01).box("trim", [0.05, 1.6, 1.6], [-2.66, 1.62, 0], 0.01);
  for (const s of [-1, 1]) { for (const x of [-2, -1.28]) wheel(k, x, s * 0.72); k.box("galv", [1.3, 0.3, 0.05], [0.2, 0.5, s * 0.84], 0.01).box("lampRed", [0.03, 0.1, 0.2], [-2.68, 0.62, s * 0.66], 0); }
  cab(k, 1.35, body);
}
/** Articulated lorry, 8.1 long. Trailer rear at x = -4.1, nose at +4. */
export function semi(k: Mason, body: Mat = "accent", box: Mat = "truckBox") {
  k.box(box, [5.9, 1.95, 1.78], [-1.15, 1.78, 0], 0.04).box("steel", [5.94, 0.07, 1.82], [-1.15, 0.8, 0], 0.01).box("dark", [5.2, 0.14, 0.8], [-0.9, 0.68, 0], 0.02).box("dark", [1.2, 0.2, 1], [1.9, 0.52, 0], 0.03).box("trim", [0.04, 1.8, 1.62], [-4.1, 1.78, 0], 0.01);
  for (const s of [-1, 1]) {
    for (const x of [-3.4, -2.7, -2, 1.75]) wheel(k, x, s * 0.72);
    k.box("galv", [2.4, 0.34, 0.04], [-0.3, 0.56, s * 0.84], 0.01).box("steel", [0.08, 0.5, 0.08], [1, 0.4, s * 0.5], 0.01).box("lampRed", [0.03, 0.1, 0.2], [-4.13, 0.72, s * 0.66], 0);
  }
  cab(k, 2.55, body);
}
/** Counterbalance forklift, forks towards +X. `load` adds a case on the forks. */
export function forklift(k: Mason, load = false) {
  k.box("yellow", [0.95, 0.5, 0.72], [-0.15, 0.5, 0], 0.08).box("dark", [0.5, 0.62, 0.7], [-0.62, 0.56, 0], 0.12).box("rubber", [0.36, 0.12, 0.42], [-0.12, 0.8, 0], 0.04).box("rubber", [0.1, 0.42, 0.42], [-0.34, 1, 0], 0.04, [0, 0, 0.15]);
  for (const s of [-1, 1]) {
    k.cyl("rubber", 0.2, 0.2, 0.18, [0.26, 0.2, s * 0.34], FLAT, 12).cyl("rubber", 0.17, 0.17, 0.16, [-0.6, 0.17, s * 0.32], FLAT, 12);
    k.box("trim", [0.05, 1.1, 0.05], [0.26, 1.2, s * 0.31], 0, [0, 0, 0.12]).box("trim", [0.05, 1.05, 0.05], [-0.48, 1.2, s * 0.31], 0).box("steel", [0.07, 1.9, 0.07], [0.5, 1.02, s * 0.22], 0.01).box("steel", [0.72, 0.035, 0.09], [0.9, load ? 0.34 : 0.1, s * 0.16], 0);
  }
  k.box("trim", [0.84, 0.05, 0.7], [-0.12, 1.74, 0], 0.01).box("steel", [0.06, 0.08, 0.5], [0.5, 1.92, 0], 0.01).box("steel", [0.05, 0.3, 0.56], [0.55, load ? 0.46 : 0.24, 0], 0.01).cyl("dark", 0.13, 0.13, 0.03, [0.12, 1.06, 0], [0, 0, 0.9], 10).cyl("lamp", 0.05, 0.05, 0.08, [-0.4, 1.81, 0], undefined, 8);
  // Second mast stage with its chains, tilt rams, guard slats, lights, vents and the gas bottle behind.
  for (const s of [-1, 1]) {
    k.box("galv", [0.05, 1.72, 0.045], [0.53, 1.02, s * 0.15], 0).box("dark", [0.018, 1.5, 0.018], [0.515, 1.1, s * 0.08], 0).pipe("steel", 0.022, [[0.2, 0.62, s * 0.2], [0.48, 0.95, s * 0.2]], 8);
    k.box("dark", [0.06, 0.1, 0.1], [0.3, 1.62, s * 0.27], 0.015).box("lamp", [0.012, 0.07, 0.07], [0.335, 1.62, s * 0.27], 0.005).box("lampRed", [0.012, 0.06, 0.08], [-0.875, 0.74, s * 0.24], 0).box("hazard", [0.5, 0.07, 0.008], [-0.1, 0.36, s * 0.364], 0);
    k.cyl("steel", 0.09, 0.09, 0.19, [0.26, 0.2, s * 0.34], FLAT, 10).cyl("steel", 0.075, 0.075, 0.17, [-0.6, 0.17, s * 0.32], FLAT, 10).pipe("dark", 0.01, [[0.26, 1.5, s * 0.31], [0.3, 1.5, s * 0.42]], 6).box("dark", [0.02, 0.1, 0.07], [0.3, 1.5, s * 0.44], 0.006);
  }
  for (let i = 0; i < 5; i++) k.box("trim", [0.035, 0.03, 0.62], [-0.42 + i * 0.15, 1.78, 0], 0).box("rubber", [0.012, 0.03, 0.4], [-0.875, 0.42 + i * 0.055, 0], 0);
  for (let i = -2; i <= 2; i++) k.box("steel", [0.025, 0.62, 0.02], [0.59, load ? 0.8 : 0.5, i * 0.11], 0);
  k.box("steel", [0.03, 0.04, 0.56], [0.59, load ? 1.1 : 0.8, 0], 0).cyl("galv", 0.11, 0.11, 0.46, [-0.62, 0.98, 0], FLAT, 14).pipe("dark", 0.018, [[0.2, 0.75, 0], [0.12, 1.05, 0]], 6);
  if (load) pallet(k, 0.98, 0.36, 0).box("carton", [0.62, 0.5, 0.6], [0.98, 0.74, 0], 0.02);
  worker(k, -0.12, 0.28, 0, 0, true);
}
export function pallet(k: Mason, x: number, y: number, z: number, w = 0.8, d = 0.72): Mason {
  for (const s of [-0.42, 0, 0.42]) k.box("pallet", [w, 0.08, 0.08], [x, y + 0.04, z + s * d], 0);
  for (let i = 0; i < 5; i++) k.box("pallet", [w * 0.15, 0.025, d], [x + (i / 4 - 0.5) * w * 0.85, y + 0.093, z], 0);
  return k;
}
/** A person in a high-visibility vest, boots, gloves and a hard hat, about 1.15 units tall, facing +X. `board` puts a clipboard in their hands. */
export function worker(k: Mason, x: number, y: number, z: number, turn = 0, seated = false, board = false) {
  k.at([x, y, z], turn, (t) => {
    const h = seated ? 0.62 : 0.5;
    for (const s of [-1, 1]) {
      if (seated) t.pipe("trim", 0.058, [[0, h + 0.04, s * 0.07], [0.26, h + 0.05, s * 0.085], [0.3, h - 0.22, s * 0.085]], 8).box("dark", [0.16, 0.06, 0.08], [0.34, h - 0.25, s * 0.085], 0.02);
      else {
        // One foot a little ahead of the other, so they stand rather than hang.
        const step = s * 0.035;
        t.pipe("trim", 0.06, [[0, 0.5, s * 0.065], [step + 0.015, 0.28, s * 0.075], [step, 0.07, s * 0.08]], 8).cyl("paint", 0.065, 0.065, 0.026, [step + 0.006, 0.18, s * 0.078], undefined, 8).box("dark", [0.17, 0.06, 0.085], [step + 0.03, 0.03, s * 0.08], 0.02).cyl("dark", 0.056, 0.062, 0.08, [step, 0.085, s * 0.08], undefined, 8);
      }
      // Arms: sleeve, forearm, glove.
      const hand: V = board ? [0.21, h + 0.24, s * 0.085] : seated ? [0.3, h + 0.24, s * 0.1] : [0.13, h + 0.06, s * 0.17], elbow: V = board || seated ? [0.04, h + 0.16, s * 0.2] : [0.02, h + 0.19, s * 0.19];
      t.pipe("vest", 0.044, [[0, h + 0.37, s * 0.135], elbow], 8).ball("vest", 0.056, [0, h + 0.375, s * 0.125], 1, false, 8).pipe("trim", 0.034, [elbow, hand], 8).ball("trim", 0.042, elbow, 1, false, 8).ball("dark", 0.04, hand, 0.9, false, 8);
    }
    t.box("trim", [0.17, 0.12, 0.22], [0, h + 0.03, 0], 0.04).cyl("dark", 0.118, 0.118, 0.025, [0, h + 0.085, 0], undefined, 12);
    t.cyl("vest", 0.132, 0.112, 0.31, [0, h + 0.235, 0], undefined, 12).ball("vest", 0.132, [0, h + 0.385, 0], 0.42, true, 12);
    for (const b of [0.16, 0.25]) t.cyl("paint", 0.124 + b * 0.03, 0.122 + b * 0.02, 0.022, [0, h + b, 0], undefined, 12);
    for (const s of [-1, 1]) t.box("paint", [0.012, 0.2, 0.022], [0.122, h + 0.33, s * 0.06], 0, [0, 0, 0.12]);
    t.cyl("skin", 0.042, 0.046, 0.07, [0, h + 0.455, 0], undefined, 8).ball("skin", 0.08, [0.004, h + 0.54, 0], 1.16, false, 12).ball("skin", 0.014, [0.085, h + 0.535, 0], 1.2, false, 6);
    t.ball("yellow", 0.098, [0, h + 0.572, 0], 0.88, true, 14).cyl("yellow", 0.108, 0.108, 0.012, [0.004, h + 0.572, 0], undefined, 14).box("yellow", [0.07, 0.01, 0.12], [0.11, h + 0.568, 0], 0.004, [0, 0, -0.15]).box("yellow", [0.16, 0.016, 0.022], [0, h + 0.657, 0], 0.006);
    for (const s of [-1, 1]) t.cyl("dark", 0.026, 0.026, 0.022, [0, h + 0.54, s * 0.083], FLAT, 8);
    if (board) t.box("timber", [0.19, 0.012, 0.15], [0.26, h + 0.27, 0], 0.003, [0, 0, 0.45]).box("white", [0.165, 0.004, 0.13], [0.257, h + 0.279, 0], 0, [0, 0, 0.45]).box("steel", [0.02, 0.014, 0.06], [0.327, h + 0.312, 0], 0, [0, 0, 0.45]);
  });
}
/** Saloon car, 2.9 long, drawn in white so that instance colours tint the body. */
export function car(k: Mason) {
  k.prism("tint", [[-1.42, 0.24], [1.4, 0.24], [1.45, 0.5], [1.32, 0.62], [0.62, 0.7], [-1.36, 0.72], [-1.45, 0.56]], 1.16, [0, 0, 0]);
  k.prism("windscreen", [[-1.16, 0.7], [0.64, 0.69], [0.16, 1.02], [-0.78, 1.04]], 1, [0, 0, 0]).prism("tint", [[-0.76, 1.02], [0.14, 1], [0.1, 1.05], [-0.72, 1.07]], 0.94, [0, 0, 0]);
  for (const s of [-1, 1]) { for (const x of [-0.9, 0.9]) k.cyl("rubber", 0.21, 0.21, 0.16, [x, 0.21, s * 0.52], FLAT, 12).cyl("steel", 0.12, 0.12, 0.17, [x, 0.21, s * 0.52], FLAT, 8); k.box("white", [0.04, 0.08, 0.22], [1.42, 0.5, s * 0.4], 0).box("red", [0.04, 0.08, 0.22], [-1.42, 0.58, s * 0.4], 0); }
}
export function lampPost(k: Mason, x: number, z: number, h = 4.6, turn = 0) {
  k.at([x, 0, z], turn, (t) => t.cyl("concrete", 0.2, 0.24, 0.3, [0, 0.15, 0], undefined, 8).cyl("galv", 0.04, 0.07, h, [0, h / 2, 0], undefined, 8).box("galv", [0.07, 0.05, 1.1], [0, h, 0.5], 0.01).box("trim", [0.24, 0.07, 0.5], [0, h - 0.01, 1], 0.02).box("lamp", [0.18, 0.03, 0.42], [0, h - 0.055, 1], 0));
}
export function bollard(k: Mason, x: number, z: number) { k.cyl("hazard", 0.08, 0.08, 0.6, [x, 0.3, z], undefined, 8); }
/** Roller door in a wall facing +Z, with frame, bumpers and a lamp. `open` leaves the bottom part clear. */
export function dockDoor(k: Mason, x: number, z: number, w = 2, h = 2.4, mat: Mat = "door", open = 0) {
  k.box("dark", [w, h, 0.06], [x, h / 2 + 0.02, z + 0.01], 0);
  k.box(mat, [w, h * (1 - open), 0.06], [x, h - (h * (1 - open)) / 2, z + 0.06], 0);
  for (const s of [-1, 1]) k.box("trim", [0.14, h + 0.1, 0.16], [x + s * (w / 2 + 0.07), h / 2, z + 0.06], 0.02).box("rubber", [0.18, 0.45, 0.2], [x + s * (w / 2 - 0.1), 0.62, z + 0.18], 0.03).box("hazard", [0.16, 0.8, 0.02], [x + s * (w / 2 + 0.07), 0.45, z + 0.15], 0);
  k.box("trim", [w + 0.3, 0.2, 0.22], [x, h + 0.1, z + 0.08], 0.02).box("galv", [0.2, 0.1, 0.2], [x, h + 0.55, z + 0.12], 0.02).box("lamp", [0.34, 0.07, 0.16], [x, h + 0.48, z + 0.22], 0.01);
}
/** Flat canopy on struts over a door facing +Z. */
export function canopy(k: Mason, x: number, y: number, z: number, w: number, d: number, mat: Mat = "roof") {
  k.box(mat, [w, 0.1, d], [x, y, z + d / 2], 0.02, [0.06, 0, 0]).box("trim", [w + 0.04, 0.18, 0.06], [x, y - 0.05, z + d], 0.01);
  for (const s of [-1, 1]) k.pipe("galv", 0.035, [[x + s * (w / 2 - 0.2), y + 0.8, z], [x + s * (w / 2 - 0.2), y + 0.02, z + d * 0.85]], 6);
}
/** Gutter with downpipes along a front or back wall. */
export function gutter(k: Mason, x0: number, x1: number, y: number, z: number, drops: number) {
  k.box("galv", [x1 - x0, 0.14, 0.16], [(x0 + x1) / 2, y, z], 0.02);
  for (let i = 0; i <= drops; i++) k.cyl("galv", 0.06, 0.06, y, [x0 + 0.25 + (i * (x1 - x0 - 0.5)) / drops, y / 2, z], undefined, 6);
}
/** Wind-driven roof ventilator. */
export function roofVent(k: Mason, x: number, y: number, z: number, r = 0.34) {
  k.cyl("galv", r * 0.7, r * 0.8, 0.36, [x, y + 0.1, z], undefined, 10).ball("steel", r, [x, y + 0.48, z], 0.75, false, 10).cyl("galv", 0.04, r * 0.7, 0.08, [x, y + 0.74, z], undefined, 10);
}
/** Packaged roof unit with fans and louvres. */
export function airUnit(k: Mason, x: number, y: number, z: number, w = 2.2, d = 1.4, fans = 2) {
  k.box("galv", [w, 0.9, d], [x, y + 0.6, z], 0.04).box("trim", [w - 0.2, 0.14, d - 0.2], [x, y + 0.08, z], 0).box("door", [w * 0.8, 0.5, 0.03], [x, y + 0.58, z + d / 2 + 0.01], 0).box("door", [0.03, 0.5, d * 0.75], [x + w / 2 + 0.01, y + 0.58, z], 0);
  for (let i = 0; i < fans; i++) { const fx = x + ((i + 0.5) / fans - 0.5) * w; k.cyl("trim", d * 0.3, d * 0.32, 0.16, [fx, y + 1.1, z], undefined, 14).cyl("dark", d * 0.26, d * 0.26, 0.02, [fx, y + 1.185, z], undefined, 14).box("steel", [d * 0.5, 0.02, 0.07], [fx, y + 1.2, z], 0, [0, 0.5 + i, 0]).box("steel", [0.07, 0.02, d * 0.5], [fx, y + 1.2, z], 0, [0, 0.5 + i, 0]); }
}
/** Dust cyclone on a steel frame, fed at the top. */
export function cyclone(k: Mason, x: number, z: number, r = 0.8, top = 6.4) {
  k.cyl("steel", r, r, 1.9, [x, top - 0.95, z], undefined, 20).cyl("steel", r, 0.16, 2, [x, top - 2.9, z], undefined, 20).cyl("galv", r * 0.45, r * 0.45, 0.8, [x, top + 0.35, z], undefined, 14).cyl("steel", 0.1, r * 0.62, 0.3, [x, top + 0.9, z], undefined, 14).box("trim", [0.46, 0.36, 0.46], [x, top - 4, z], 0.03);
  for (const y of [top - 0.05, top - 1.85]) k.cyl("galv", r + 0.05, r + 0.05, 0.08, [x, y, z], undefined, 20);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box("trim", [0.1, top - 1.8, 0.1], [x + a * r * 0.85, (top - 1.8) / 2, z + b * r * 0.85], 0);
  for (const a of [-1, 1]) for (const y of [1.6, 3.4]) k.box("trim", [r * 1.7, 0.07, 0.07], [x, y, z + a * r * 0.85], 0).box("trim", [0.07, 0.07, r * 1.7], [x + a * r * 0.85, y, z], 0);
}
/** Ribbed storage silo with a cone roof, ladder and legs hidden by a skirt. */
export function silo(k: Mason, x: number, z: number, r = 1.4, h = 6.6) {
  k.cyl("concrete", r + 0.25, r + 0.25, 0.3, [x, 0.15, z], undefined, 24).cyl("duct", r, r, h, [x, 0.3 + h / 2, z], undefined, 28).cyl("roof", 0.25, r + 0.08, r * 0.5, [x, 0.3 + h + r * 0.25, z], undefined, 28).cyl("galv", 0.28, 0.28, 0.2, [x, 0.4 + h + r * 0.5, z], undefined, 12);
  for (let i = 1; i < 5; i++) k.cyl("galv", r + 0.03, r + 0.03, 0.07, [x, 0.3 + (i * h) / 5, z], undefined, 28, true);
  for (const s of [-0.16, 0.16]) k.box("trim", [0.04, h, 0.04], [x + s, 0.3 + h / 2, z + r + 0.14], 0);
  for (let y = 0.6; y < h; y += 0.4) k.box("trim", [0.3, 0.03, 0.03], [x, y, z + r + 0.14], 0);
}
/** Four posts, rails and rollers for a belt at height `y` along X. */
export function belt(k: Mason, x0: number, x1: number, y: number, z: number, w = 0.8, rise = 0) {
  const len = x1 - x0, x = (x0 + x1) / 2, a = Math.atan2(rise, len), l = Math.hypot(len, rise), c = y + rise / 2;
  k.box("rubber", [l, 0.06, w], [x, c, z], 0, [0, 0, a]);
  for (const s of [-1, 1]) k.box("machine", [l, 0.18, 0.06], [x, c + 0.02, z + s * (w / 2 + 0.03)], 0.015, [0, 0, a]);
  const n = Math.max(1, Math.round(len / 1.6));
  for (let i = 0; i <= n; i++) { const px = x0 + 0.15 + (i * (len - 0.3)) / n, py = y + (rise * i) / n; for (const s of [-1, 1]) k.box("trim", [0.07, py - 0.05, 0.07], [px, (py - 0.05) / 2, z + s * (w / 2)], 0); k.box("trim", [0.05, 0.05, w], [px, py * 0.45, z], 0); }
  for (const [px, py] of [[x0, y], [x1, y + rise]] as const) k.cyl("steel", 0.09, 0.09, w, [px, py, z], FLAT, 10);
}
export { ALONG, FLAT };
