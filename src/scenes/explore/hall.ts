import type { Kit } from "@/scenes/shared/kit";

/**
 * The building a stop's interior stands in: a floor plate with joints and painted walkways, and a back wall with
 * columns, windows, a roof beam and ducting. Open at the front and sides, so nothing is ever between you and the work.
 */
export function drawHall(k: Kit, r: number) {
  const w = r * 2.5, front = r * 0.8, back = -r * 0.76, d = front - back, mid = (front + back) / 2, high = 1.75;
  k.box("slab", [w, 0.04, d], [0, -0.022, mid], 0);
  k.box("structure", [w + 0.12, 0.05, 0.14], [0, -0.01, front], 0.01);
  for (let x = -w / 2 + 1.6; x < w / 2; x += 1.6) k.box("line", [0.015, 0.004, d], [x, 0, mid], 0);
  for (let z = back + 1.6; z < front; z += 1.6) k.box("line", [w, 0.004, 0.015], [0, 0, z], 0);
  // Painted walkway along the front.
  for (const z of [front - 0.35, front - 1.15]) k.box("paper", [w - 0.6, 0.008, 0.05], [0, 0.002, z], 0);

  // Back wall: a plinth, a band of windows with mullions, cladding above.
  k.box("structure", [w, 0.5, 0.12], [0, 0.25, back], 0.01);
  k.box("glass", [w, 0.7, 0.04], [0, 0.85, back], 0);
  k.box("machine", [w, high - 1.2, 0.1], [0, 1.2 + (high - 1.2) / 2, back], 0.01);
  for (let x = -w / 2 + 0.55; x < w / 2; x += 0.55) k.box("steel", [0.025, 0.7, 0.06], [x, 0.85, back], 0);
  for (const y of [0.5, 1.2]) k.box("steel", [w, 0.04, 0.09], [0, y, back + 0.02], 0);
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) {
    k.box("structure", [0.12, high + 0.2, 0.16], [x, (high + 0.2) / 2, back + 0.08], 0.02);
    k.box("structure", [0.3, 0.06, 0.34], [x, 0.03, back + 0.08], 0.01);
  }
  k.box("structure", [w + 0.2, 0.09, 0.14], [0, high + 0.2, back + 0.08], 0.02);
  // Ducting hung under the beam, with collars and drops.
  k.cyl("steel", 0.12, 0.12, w * 0.92, [0, high - 0.12, back + 0.36], [0, 0, Math.PI / 2], 16);
  for (let x = -w * 0.42; x <= w * 0.43; x += w * 0.21) {
    k.ring("dark", 0.13, 0.018, [x, high - 0.12, back + 0.36], [0, Math.PI / 2, 0]);
    k.cyl("steel", 0.06, 0.06, 0.5, [x + 0.3, high - 0.42, back + 0.36], undefined, 10);
  }
  // Fire cabinet, switchboard and a door, so the wall reads at a human scale.
  k.box("accent", [0.28, 0.4, 0.08], [-w * 0.33, 0.55, back + 0.11], 0.02);
  k.box("dark", [0.7, 0.7, 0.1], [w * 0.3, 0.4, back + 0.11], 0.02).box("screen", [0.24, 0.16, 0.02], [w * 0.3 - 0.15, 0.6, back + 0.17], 0);
  k.box("dark", [0.75, 1.05, 0.06], [w * 0.09, 0.53, back + 0.09], 0.02).box("paper", [0.06, 0.06, 0.04], [w * 0.09 + 0.25, 0.6, back + 0.14], 0.01);
}
