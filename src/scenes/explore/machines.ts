import type { Kit } from "@/scenes/shared/kit";
import type { StationShape } from "./flow";

/* One detailed model per kind of station. Each stands on the origin, straddles the belt at y 0.42 and stays under 1.7 tall. */

const legs = (k: Kit, x: number, z: number, h: number) => { for (const sx of [-x, x]) for (const sz of [-z, z]) { k.box("dark", [0.07, h, 0.07], [sx, h / 2, sz], 0.01); k.box("structure", [0.13, 0.03, 0.13], [sx, 0.015, sz], 0.005); } };
/** A small operator panel on its own post, with a screen and three buttons. */
const console_ = (k: Kit, x: number) => {
  k.box("dark", [0.06, 0.6, 0.06], [x, 0.3, 0.46], 0.01).box("machine", [0.26, 0.24, 0.1], [x, 0.7, 0.46], 0.03).box("screen", [0.18, 0.11, 0.01], [x, 0.73, 0.515], 0);
  for (const dx of [-0.06, 0, 0.06]) k.cyl("accent", 0.016, 0.016, 0.02, [x + dx, 0.62, 0.515], [Math.PI / 2, 0, 0], 8);
};
const bale = (k: Kit, x: number, y: number, z: number, turn = 0) => {
  k.box("leafDeep", [0.34, 0.2, 0.26], [x, y, z], 0.07, [0, turn, 0]);
  for (const dx of [-0.09, 0.09]) k.box("wood", [0.025, 0.21, 0.27], [x + dx * Math.cos(turn), y, z - dx * Math.sin(turn)], 0, [0, turn, 0]);
};

const DRAW: Record<StationShape, (k: Kit) => void> = {
  drum: (k) => {
    legs(k, 0.42, 0.34, 0.5);
    k.box("structure", [0.98, 0.06, 0.76], [0, 0.34, 0], 0.01);
    k.cyl("machine", 0.34, 0.34, 0.86, [0, 0.82, 0], [0, 0, Math.PI / 2], 28);
    for (const x of [-0.3, 0, 0.3]) k.ring("steel", 0.345, 0.022, [x, 0.82, 0], [0, Math.PI / 2, 0]);
    for (const x of [-0.45, 0.45]) { k.cyl("dark", 0.2, 0.2, 0.05, [x, 0.82, 0], [0, 0, Math.PI / 2]); k.cyl("steel", 0.06, 0.06, 0.09, [x, 0.82, 0], [0, 0, Math.PI / 2], 12); }
    k.cyl("steel", 0.2, 0.09, 0.28, [-0.22, 1.27, 0], undefined, 4).box("structure", [0.3, 0.05, 0.3], [-0.22, 1.43, 0], 0.01);
    k.box("dark", [0.24, 0.2, 0.2], [0.32, 0.47, -0.38], 0.04).cyl("steel", 0.09, 0.09, 0.06, [0.32, 0.6, -0.34], [Math.PI / 2, 0, 0], 12);
    console_(k, 0.42);
  },
  tower: (k) => {
    legs(k, 0.34, 0.3, 0.62);
    k.cyl("machine", 0.3, 0.12, 0.42, [0, 0.82, 0]).cyl("machine", 0.3, 0.3, 0.5, [0, 1.28, 0]).cyl("steel", 0.18, 0.3, 0.1, [0, 1.58, 0]);
    for (const y of [1.04, 1.52]) k.ring("dark", 0.305, 0.018, [0, y, 0], [Math.PI / 2, 0, 0]);
    k.cyl("steel", 0.08, 0.08, 0.5, [0.3, 1.5, -0.1], [0, 0, Math.PI / 2], 12).cyl("steel", 0.08, 0.08, 1.45, [0.55, 0.78, -0.1], undefined, 12);
    for (const x of [-0.45, -0.31]) k.box("dark", [0.02, 1.4, 0.02], [x, 0.7, 0.22], 0);
    for (let y = 0.14; y < 1.4; y += 0.16) k.box("dark", [0.14, 0.015, 0.015], [-0.38, y, 0.22], 0);
    k.cyl("screen", 0.07, 0.07, 0.02, [0, 1.3, 0.305], [Math.PI / 2, 0, 0]);
  },
  hood: (k) => {
    k.box("dark", [0.98, 0.1, 0.8], [0, 0.05, 0], 0.02);
    for (const z of [-0.36, 0.36]) k.box("machine", [0.92, 0.3, 0.06], [0, 0.24, z], 0.01);
    k.box("machine", [0.92, 0.52, 0.74], [0, 0.86, 0], 0.05);
    for (const x of [-0.24, 0.08]) k.box("glass", [0.24, 0.24, 0.02], [x, 0.9, 0.375], 0).box("steel", [0.27, 0.025, 0.035], [x, 0.76, 0.38], 0);
    for (let i = 0; i < 5; i++) k.box("dark", [0.14, 0.018, 0.01], [0.32, 0.76 + i * 0.06, 0.378], 0);
    for (const x of [-0.24, 0.2]) { k.cyl("steel", 0.09, 0.09, 0.36, [x, 1.3, -0.14]); k.cyl("dark", 0.14, 0.1, 0.05, [x, 1.5, -0.14]); }
    console_(k, 0.42);
  },
  press: (k) => {
    k.box("dark", [0.9, 0.14, 0.74], [0, 0.07, 0], 0.03);
    for (const x of [-0.36, 0.36]) for (const z of [-0.28, 0.28]) k.cyl("steel", 0.04, 0.04, 1.26, [x, 0.76, z], undefined, 12);
    k.box("machine", [0.9, 0.2, 0.72], [0, 1.42, 0], 0.05).cyl("structure", 0.14, 0.14, 0.22, [0, 1.6, 0]);
    k.cyl("steel", 0.07, 0.07, 0.32, [0, 1.16, 0], undefined, 12).box("structure", [0.6, 0.09, 0.56], [0, 0.98, 0], 0.02);
    k.box("leafDeep", [0.46, 0.22, 0.4], [0, 0.6, 0], 0.04);
    console_(k, 0.52);
  },
  scale: (k) => {
    k.box("dark", [0.96, 0.08, 0.9], [0, 0.04, 0], 0.02).box("machine", [0.86, 0.04, 0.8], [0, 0.1, 0], 0.01);
    for (let x = -0.33; x <= 0.34; x += 0.165) k.box("steel", [0.02, 0.006, 0.78], [x, 0.123, 0], 0);
    k.box("structure", [0.86, 0.03, 0.24], [0, 0.045, 0.55], 0.005, [0.25, 0, 0]);
    k.box("dark", [0.06, 1.1, 0.06], [-0.44, 0.55, -0.4], 0.01).box("dark", [0.36, 0.24, 0.08], [-0.34, 1.18, -0.4], 0.03).box("screen", [0.28, 0.15, 0.01], [-0.34, 1.19, -0.355], 0);
    bale(k, -0.05, 0.54, 0, 0.2); bale(k, 0.28, 0.54, 0.02, -0.3); bale(k, 0.1, 0.74, 0.01, 0.1);
  },
  table: (k) => {
    legs(k, 0.42, 0.32, 0.5);
    k.box("wood", [0.98, 0.06, 0.74], [0, 0.53, 0], 0.01);
    for (const x of [-0.45, 0.45]) k.box("dark", [0.05, 0.7, 0.05], [x, 0.9, -0.34], 0.01);
    k.box("machine", [0.96, 0.08, 0.2], [0, 1.27, -0.28], 0.02).box("paper", [0.86, 0.012, 0.13], [0, 1.22, -0.26], 0);
    for (let i = 0; i < 14; i++) k.box(i % 3 ? "leaf" : "leafDeep", [0.17, 0.025, 0.09], [-0.32 + (i % 5) * 0.16, 0.575 + (i % 2) * 0.02, -0.18 + ((i * 3) % 5) * 0.09], 0.01, [0, i * 1.3, 0]);
    k.box("structure", [0.26, 0.14, 0.24], [0.56, 0.07, 0.3], 0.02).box("leafDeep", [0.2, 0.05, 0.18], [0.56, 0.16, 0.3], 0.02);
  },
  probe: (k) => {
    legs(k, 0.4, 0.28, 0.5);
    k.box("machine", [0.92, 0.07, 0.66], [0, 0.53, 0], 0.02);
    bale(k, -0.18, 0.67, 0.02);
    k.box("dark", [0.05, 0.78, 0.05], [0.14, 0.96, -0.18], 0.01).box("dark", [0.36, 0.045, 0.05], [-0.02, 1.33, -0.18], 0.01).cyl("steel", 0.012, 0.012, 0.48, [-0.18, 1.07, -0.18], undefined, 8);
    k.box("machine", [0.34, 0.26, 0.14], [0.26, 0.72, 0.1], 0.04).box("screen", [0.25, 0.14, 0.01], [0.26, 0.75, 0.175], 0);
    console_(k, 0.52);
  },
  store: (k) => {
    for (let x = -0.4; x <= 0.41; x += 0.2) k.box("wood", [0.13, 0.04, 0.82], [x, 0.11, 0], 0.005);
    for (const z of [-0.36, 0, 0.36]) k.box("wood", [0.94, 0.08, 0.08], [0, 0.05, z], 0.005);
    for (let row = 0; row < 3; row++) for (const x of [-0.22, 0.22]) for (const z of [-0.18, 0.18]) if (row < 2 || (x < 0 && z < 0)) bale(k, x, 0.24 + row * 0.22, z, (row + x) * 0.12);
  },
};
export const drawStation = (shape: StationShape) => DRAW[shape];

/** A person in a high-visibility vest and hard hat, facing the belt from behind it. */
export function drawOperator(k: Kit) {
  for (const x of [-0.07, 0.07]) { k.box("dark", [0.09, 0.4, 0.11], [x, 0.22, 0], 0.03); k.box("dark", [0.1, 0.06, 0.17], [x, 0.03, 0.03], 0.02); }
  k.box("accent", [0.27, 0.34, 0.17], [0, 0.59, 0], 0.07).box("paper", [0.28, 0.035, 0.18], [0, 0.54, 0], 0);
  for (const x of [-0.17, 0.17]) k.box("accent", [0.07, 0.32, 0.08], [x, 0.58, 0.03], 0.03, [-0.25, 0, 0]);
  k.cyl("wood", 0.08, 0.08, 0.14, [0, 0.85, 0], undefined, 14);
  k.cyl("paper", 0.06, 0.1, 0.08, [0, 0.95, 0], undefined, 16).cyl("paper", 0.12, 0.12, 0.015, [0, 0.915, 0], undefined, 16);
}
