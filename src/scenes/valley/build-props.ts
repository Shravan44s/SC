import type { Mason, Mat } from "./build-mason";

type V = readonly [number, number, number];
const FLAT: V = [Math.PI / 2, 0, 0], ALONG: V = [0, 0, Math.PI / 2];

/** Road wheel: tyre with a raised tread, dished rim, hub and wheel nuts on the outer side. */
function wheel(k: Mason, x: number, z: number, r = 0.33, w = 0.22) {
  const out = Math.sign(z) || 1, face = z + out * (w / 2);
  k.cyl("rubber", r * 0.96, r * 0.96, w, [x, r, z], FLAT, 24).cyl("dark", r, r, w * 0.72, [x, r, z], FLAT, 24);
  k.cyl("steel", r * 0.64, r * 0.64, w + 0.02, [x, r, z], FLAT, 20).cyl("trim", r * 0.52, r * 0.52, w + 0.03, [x, r, z], FLAT, 18).cyl("galv", r * 0.24, r * 0.3, w + 0.07, [x, r, z], FLAT, 12);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl("steel", 0.016, 0.016, 0.03, [x + Math.cos(a) * r * 0.4, r + Math.sin(a) * r * 0.4, face + out * 0.02], FLAT, 5); }
}
/** Twin wheels on one side of a driven axle. */
function twin(k: Mason, x: number, s: number) { wheel(k, x, s * 0.74, 0.33, 0.2); k.cyl("rubber", 0.32, 0.32, 0.19, [x, 0.33, s * 0.51], FLAT, 18); }
/** Curved mudguard over a wheel. */
function guard(k: Mason, mat: Mat, x: number, z: number, r = 0.33, w = 0.25) {
  for (let i = 0; i < 7; i++) { const a = 0.25 + (i / 6) * (Math.PI - 0.5), R = r + 0.07; k.box(mat, [0.19, 0.03, w], [x + Math.cos(a) * R, r + Math.sin(a) * R, z], 0, [0, 0, a + Math.PI / 2]); }
}
/** Truck cab, facing +X. Origin under the rear of the cab. */
function cab(k: Mason, x: number, body: Mat) {
  k.prism(body, [[0, 0.62], [1.27, 0.62], [1.3, 1.15], [1.12, 2.05], [0.95, 2.12], [0, 2.12]], 1.62, [x, 0, 0]);
  k.box("dark", [0.04, 0.76, 1.5], [x + 1.213, 1.6, 0], 0.01, [0, 0, 0.197]).box("windscreen", [0.05, 0.7, 1.42], [x + 1.224, 1.6, 0], 0.01, [0, 0, 0.197]);
  // Grille with slats and a badge, bumper, number plate and wipers.
  k.box("dark", [0.06, 0.4, 0.92], [x + 1.29, 0.92, 0], 0.015).box("trim", [0.2, 0.3, 1.66], [x + 1.27, 0.5, 0], 0.05).box("dark", [0.14, 0.08, 1.5], [x + 1.25, 0.33, 0], 0.02).box("white", [0.012, 0.1, 0.36], [x + 1.378, 0.5, 0], 0);
  for (let i = 0; i < 5; i++) k.box("steel", [0.03, 0.025, 0.88], [x + 1.325, 0.77 + i * 0.075, 0], 0);
  k.cyl("steel", 0.075, 0.075, 0.03, [x + 1.345, 0.96, 0], ALONG, 16);
  // Sun visor, roof deflector and marker lights.
  k.box("windscreen", [0.22, 0.03, 1.5], [x + 1.2, 2.1, 0], 0.01, [0, 0, -0.3]).prism(body, [[0.05, 2.12], [0.95, 2.12], [0.3, 2.45], [0.05, 2.45]], 1.5, [x, 0, 0]).box("dark", [1.36, 0.2, 1.5], [x + 0.62, 0.5, 0], 0.03);
  for (const z of [-0.6, -0.2, 0.2, 0.6]) k.box("yellow", [0.07, 0.04, 0.1], [x + 0.97, 2.14, z], 0.01);
  for (const s of [-1, 1]) {
    k.box("dark", [0.015, 0.46, 0.018], [x + 1.275, 1.45, s * 0.3], 0, [s * 0.5, 0, 0.197]);
    // Headlamp cluster: housing, main beam, indicator; fog lamp in the bumper.
    k.box("dark", [0.08, 0.2, 0.32], [x + 1.275, 0.8, s * 0.63], 0.02).box("lamp", [0.03, 0.12, 0.19], [x + 1.322, 0.8, s * 0.6], 0.01).box("yellow", [0.03, 0.12, 0.07], [x + 1.322, 0.8, s * 0.74], 0.01).box("lamp", [0.02, 0.07, 0.13], [x + 1.375, 0.46, s * 0.6], 0.008);
    // Door: window in its rubber, shut lines, handle and a coloured sill.
    k.box("dark", [0.7, 0.58, 0.03], [x + 0.66, 1.62, s * 0.802], 0.01).box("windscreen", [0.62, 0.5, 0.05], [x + 0.66, 1.62, s * 0.803], 0.01);
    for (const d of [0.2, 1.08]) k.box("dark", [0.014, 1.14, 0.012], [x + d, 1.4, s * 0.811], 0);
    k.box("dark", [0.9, 0.014, 0.012], [x + 0.64, 1.97, s * 0.811], 0).box("steel", [0.15, 0.035, 0.04], [x + 0.32, 1.2, s * 0.825], 0.008).box("steel", [0.02, 0.6, 0.02], [x + 0.1, 1.45, s * 0.835], 0);
    // Mirrors on their arms: a tall one and a wide-angle one below.
    for (const y of [1.5, 1.86]) k.box("dark", [0.03, 0.025, 0.2], [x + 1.12, y, s * 0.88], 0);
    k.box("dark", [0.1, 0.34, 0.16], [x + 1.12, 1.72, s * 0.99], 0.03).box("steel", [0.012, 0.28, 0.12], [x + 1.066, 1.72, s * 0.99], 0).box("dark", [0.09, 0.13, 0.15], [x + 1.12, 1.45, s * 0.99], 0.03);
    // Entry steps behind the wheel.
    k.box("dark", [0.3, 0.36, 0.14], [x + 0.17, 0.46, s * 0.73], 0.02); for (const y of [0.34, 0.54]) k.box("galv", [0.27, 0.025, 0.05], [x + 0.17, y, s * 0.815], 0);
    guard(k, "dark", x + 0.72, s * 0.72); wheel(k, x + 0.72, s * 0.72);
  }
  // Exhaust stack with its heat shield, behind the cab.
  k.cyl("galv", 0.05, 0.05, 1.85, [x - 0.08, 1.6, 0.66], undefined, 12).cyl("trim", 0.072, 0.072, 0.8, [x - 0.08, 1.35, 0.66], undefined, 12).cyl("dark", 0.04, 0.04, 0.02, [x - 0.08, 2.535, 0.66], undefined, 10);
}
/** Convex leaf outline for the side of a truck. */
const EMBLEM = Array.from({ length: 18 }, (_, i): readonly [number, number] => {
  // Two arcs meeting in a point at each end, tilted the way the midrib runs.
  const top = i < 9, u = (top ? i : i - 9) / 9, a = (top ? 1 - 2 * u : 2 * u - 1) * 0.55, b = (top ? 1 : -1) * 0.25 * (1 - (a / 0.55) ** 2);
  return [a * 0.94 - b * 0.34, a * 0.34 + b * 0.94];
});
/** Freight body from `x0` (rear doors) to `x1`, floor at `y0`: framed, with the leaf mark, marker lights and locking doors. */
function freight(k: Mason, box: Mat, body: Mat, x0: number, x1: number, y0: number, h: number, w: number) {
  const l = x1 - x0, x = (x0 + x1) / 2, y = y0 + h / 2;
  k.box(box, [l, h, w], [x, y, 0], 0.04).box("steel", [l + 0.04, 0.09, w + 0.05], [x, y0, 0], 0.01);
  k.prism("green", EMBLEM.map(([a, b]) => [a * 1.2, b * 1.2] as const), w + 0.03, [x + l * 0.12, y + 0.12, 0]).box("white", [1.1, 0.025, w + 0.045], [x + l * 0.12, y + 0.12, 0], 0, [0, 0, 0.347]);
  k.box("dark", [0.03, h - 0.08, w - 0.06], [x0 - 0.01, y, 0], 0);
  for (const s of [-1, 1]) {
    const z = s * (w / 2);
    k.box(body, [l - 0.12, 0.16, 0.02], [x, y0 + 0.24, z + s * 0.006], 0).box("galv", [l + 0.02, 0.06, 0.05], [x, y0 + h, z], 0.01);
    for (const e of [x0, x1]) k.box("galv", [0.07, h, 0.07], [e, y, z], 0.015);
    // Reflective tape and side marker lights along the floor line.
    const n = Math.round(l / 0.34);
    for (let i = 0; i < n; i++) k.box(i % 2 ? "white" : "lampRed", [0.2, 0.035, 0.012], [x0 + ((i + 0.5) / n) * l, y0, z + s * 0.03], 0);
    for (let i = 0; i < 3; i++) k.box("yellow", [0.08, 0.045, 0.03], [x0 + 0.5 + (i * (l - 1)) / 2, y0 - 0.075, z], 0.008);
    // One door leaf: panel, two locking bars with handles, hinges, top light.
    k.box(box, [0.03, h - 0.14, w / 2 - 0.08], [x0 - 0.03, y, s * (w / 4 - 0.005)], 0.01);
    for (const b of [0.14, 0.52]) { k.cyl("galv", 0.018, 0.018, h - 0.1, [x0 - 0.065, y, s * b], undefined, 8); for (const e of [-1, 1]) k.box("steel", [0.05, 0.06, 0.07], [x0 - 0.06, y + e * (h / 2 - 0.14), s * b], 0.01); k.box("steel", [0.03, 0.03, 0.2], [x0 - 0.085, y0 + 0.55, s * (b + 0.08)], 0.005); }
    for (let i = 0; i < 4; i++) k.box("steel", [0.06, 0.05, 0.1], [x0 - 0.035, y0 + 0.2 + (i * (h - 0.4)) / 3, s * (w / 2 - 0.02)], 0.008);
    k.box("lampRed", [0.03, 0.04, 0.12], [x0 - 0.04, y0 + h - 0.01, s * (w / 2 - 0.16)], 0);
  }
}
/** Rear end under the body: crash bar, light clusters, plate and mud flaps. */
function tail(k: Mason, x: number, y: number) {
  k.box("trim", [0.1, 0.13, 1.7], [x + 0.04, y - 0.24, 0], 0.02).box("hazard", [0.012, 0.09, 0.8], [x - 0.018, y - 0.24, 0], 0).box("white", [0.012, 0.09, 0.32], [x - 0.02, y - 0.1, 0], 0);
  for (const s of [-1, 1]) {
    k.box("dark", [0.05, 0.13, 0.4], [x + 0.02, y - 0.11, s * 0.62], 0.01).box("lampRed", [0.02, 0.09, 0.15], [x - 0.012, y - 0.11, s * 0.71], 0.004).box("yellow", [0.02, 0.09, 0.09], [x - 0.012, y - 0.11, s * 0.575], 0.004).box("white", [0.02, 0.09, 0.07], [x - 0.012, y - 0.11, s * 0.48], 0.004);
    k.box("trim", [0.05, 0.3, 0.06], [x + 0.1, y - 0.14, s * 0.35], 0).box("rubber", [0.02, 0.4, 0.42], [x + 0.24, 0.35, s * 0.63], 0).box("white", [0.008, 0.05, 0.3], [x + 0.226, 0.22, s * 0.63], 0);
  }
}
/** Rails between the axles that keep people out from under the truck. */
function sideRails(k: Mason, x: number, l: number, n: number) {
  for (const s of [-1, 1]) { for (const y of [0.36, 0.5, 0.64]) k.box("galv", [l, 0.055, 0.03], [x, y, s * 0.83], 0.008); for (let i = 0; i < n; i++) k.box("trim", [0.05, 0.36, 0.04], [x - l / 2 + 0.12 + (i * (l - 0.24)) / (n - 1), 0.52, s * 0.8], 0); }
}
/** Fuel tank with straps and cap, hung on the chassis at one side. */
function tank(k: Mason, x: number, z: number, l = 0.7) {
  k.cyl("galv", 0.2, 0.2, l, [x, 0.47, z], ALONG, 18).cyl("dark", 0.04, 0.04, 0.05, [x + l * 0.3, 0.68, z], undefined, 10); for (const s of [-1, 1]) k.cyl("trim", 0.208, 0.208, 0.04, [x + s * l * 0.3, 0.47, z], ALONG, 18);
}
/** Rigid box truck, 5.4 long, nose towards +X and rear doors at x = -2.7. */
export function boxTruck(k: Mason, body: Mat = "accent") {
  freight(k, "truckBox", body, -2.62, 1.13, 0.76, 1.74, 1.74); tail(k, -2.66, 0.72);
  for (const s of [-1, 1]) { k.box("dark", [4.9, 0.14, 0.08], [-0.1, 0.64, s * 0.34], 0.01); for (const x of [-2, -1.28]) { twin(k, x, s); k.box("dark", [0.62, 0.03, 0.4], [x, 0.7, s * 0.62], 0); } }
  for (const x of [-2, -1.28]) k.cyl("trim", 0.07, 0.07, 1.2, [x, 0.33, 0], FLAT, 10);
  k.pipe("trim", 0.045, [[1.5, 0.5, 0], [-1.28, 0.36, 0]], 8);
  sideRails(k, -0.02, 1.5, 3); tank(k, 0.96, -0.6, 0.5);
  // Cooling unit over the cab.
  k.box("white", [0.26, 0.62, 1.2], [1.27, 2.2, 0], 0.05).box("dark", [0.02, 0.2, 0.8], [1.405, 2.36, 0], 0);
  cab(k, 1.35, body);
}
/** Articulated lorry, 8.1 long. Trailer rear at x = -4.1, nose at +4. */
export function semi(k: Mason, body: Mat = "accent", box: Mat = "truckBox") {
  freight(k, box, body, -4.02, 1.78, 0.8, 1.94, 1.78); tail(k, -4.07, 0.76);
  for (const s of [-1, 1]) {
    for (const x of [-3.4, -2.7, -2]) wheel(k, x, s * 0.74); twin(k, 1.75, s); guard(k, "dark", 1.75, s * 0.64, 0.33, 0.44);
    k.box("dark", [2.3, 0.03, 0.3], [-2.7, 0.71, s * 0.72], 0).box("dark", [5.3, 0.14, 0.08], [-1.2, 0.69, s * 0.34], 0.01).box("dark", [2.4, 0.16, 0.08], [2, 0.5, s * 0.32], 0.01);
    // Landing legs with feet and their cross brace.
    k.box("steel", [0.1, 0.5, 0.1], [0.8, 0.5, s * 0.5], 0.01).box("steel", [0.07, 0.24, 0.07], [0.8, 0.2, s * 0.5], 0.01).box("trim", [0.24, 0.03, 0.2], [0.8, 0.08, s * 0.5], 0).pipe("trim", 0.02, [[0.8, 0.35, s * 0.5], [0.35, 0.7, s * 0.4]], 6);
  }
  for (const x of [-3.4, -2.7, -2, 1.75]) k.cyl("trim", 0.07, 0.07, 1.2, [x, 0.33, 0], FLAT, 10);
  k.box("steel", [0.05, 0.05, 1], [0.8, 0.45, 0], 0).cyl("dark", 0.36, 0.36, 0.06, [1.7, 0.71, 0], undefined, 18);
  sideRails(k, -0.5, 1.9, 4); tank(k, 2.36, -0.64, 0.46); tank(k, 2.36, 0.64, 0.46);
  // Spare wheel under the trailer, cooling unit on its nose, and the air and power lines to the cab.
  k.cyl("rubber", 0.3, 0.3, 0.18, [0.2, 0.52, 0], undefined, 18).box("white", [0.3, 1, 1.36], [1.95, 2.1, 0], 0.05).box("dark", [0.02, 0.36, 1], [2.105, 2.28, 0], 0).cyl("trim", 0.2, 0.2, 0.03, [2.11, 1.82, 0], ALONG, 16);
  (["red", "accent", "dark"] as const).forEach((m, i) => k.pipe(m, 0.018, [[2.54, 1.35, i * 0.12 - 0.12], [2.3, 0.98, i * 0.14 - 0.14], [2.02, 1.05, i * 0.14 - 0.14], [1.8, 1.3, i * 0.12 - 0.12]], 6));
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
  k.box("dark", [0.03, 0.12, 0.6], [1.43, 0.5, 0], 0).box("white", [0.01, 0.07, 0.26], [1.45, 0.36, 0], 0).box("white", [0.01, 0.07, 0.26], [-1.445, 0.46, 0], 0); for (const x of [-1.42, 1.4]) k.box("dark", [0.08, 0.1, 1.14], [x, 0.27, 0], 0.02);
  for (const s of [-1, 1]) {
    for (const x of [-0.9, 0.9]) { k.cyl("dark", 0.25, 0.25, 0.02, [x, 0.25, s * 0.575], FLAT, 16).cyl("rubber", 0.21, 0.21, 0.16, [x, 0.21, s * 0.53], FLAT, 18).cyl("steel", 0.14, 0.14, 0.17, [x, 0.21, s * 0.53], FLAT, 12).cyl("dark", 0.05, 0.05, 0.18, [x, 0.21, s * 0.53], FLAT, 8); }
    k.box("lamp", [0.04, 0.08, 0.22], [1.41, 0.52, s * 0.42], 0).box("lampRed", [0.04, 0.08, 0.22], [-1.42, 0.6, s * 0.42], 0).box("tint", [0.1, 0.08, 0.12], [0.46, 0.76, s * 0.6], 0.02);
    for (const x of [-0.82, -0.18, 0.5]) k.box("dark", [0.012, 0.4, 0.008], [x, 0.49, s * 0.582], 0); for (const x of [-0.62, 0.02]) k.box("steel", [0.11, 0.02, 0.02], [x, 0.62, s * 0.586], 0); k.box("tint", [0.05, 0.32, 0.03], [-0.26, 0.86, s * 0.495], 0);
  }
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
