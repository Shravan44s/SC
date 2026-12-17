import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from "three";
import type { Palette } from "./palette";

type V = readonly [number, number, number];
const blend = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);

/** Surface patterns drawn by the shader, so every building is one draw call. Numbers match the GLSL below. */
const PLAIN = 0, CORRUGATED = 1, BRICK = 2, CONCRETE = 3, SEAM = 4, PANES = 5, LEAF = 6, CARTON = 7, WOOD = 8, HAZARD = 9, SLATS = 10, MESH = 11, BOARD = 12;

interface Surface { color: Color; kind: number; rough: number; metal: number; glow: number }
/** Every finish used by the buildings, from the valley palette. */
function surfaces(p: Palette) {
  const s = (color: Color | string, kind = PLAIN, rough = 0.8, metal = 0, glow = 0): Surface => ({ color: new Color(color), kind, rough, metal, glow });
  const lamp = p.night ? 2.6 : 0.5, kraft = blend(p.cured, p.wall, 0.34);
  return {
    sheet: s(p.wall, CORRUGATED, 0.55, 0.15), sheetAlt: s(p.wallAlt, CORRUGATED, 0.5, 0.25), panel: s(p.wall, PLAIN, 0.6), panelAlt: s(p.wallAlt, PLAIN, 0.55, 0.1), sheetGreen: s(blend(p.forest, p.wallAlt, 0.3), CORRUGATED, 0.55, 0.15),
    roof: s(p.roof, SEAM, 0.5, 0.35), roofRed: s(p.roofRed, SEAM, 0.65, 0.15), membrane: s(blend(p.roof, p.concrete, 0.6), CONCRETE, 0.95),
    brick: s(p.brick, BRICK, 0.92), concrete: s(p.concrete, CONCRETE, 0.92), floor: s(blend(p.concrete, p.wall, 0.25), CONCRETE, 0.6, 0, p.night ? 0.16 : 0), yard: s(p.yard, CONCRETE, 0.97), asphalt: s(p.road, CONCRETE, 0.97),
    trim: s(p.trim, PLAIN, 0.6, 0.3), dark: s(blend(p.trim, "#000000", 0.55), PLAIN, 0.75), rubber: s(blend(p.trim, "#000000", 0.78), PLAIN, 0.9),
    steel: s(blend(p.steel, p.wall, 0.25), PLAIN, 0.36, 0.5), duct: s(blend(p.steel, p.wall, 0.5), CORRUGATED, 0.42, 0.35), galv: s(blend(p.steel, p.wall, 0.35), PLAIN, 0.46, 0.35), machine: s(p.machine, PLAIN, 0.42, 0.1), machineTint: s(blend(p.machine, p.crop, 0.55), PLAIN, 0.45, 0.1), mesh: s(p.steel, MESH, 0.5, 0.5),
    accent: s(p.accent, PLAIN, 0.45), truck: s(p.truck, PLAIN, 0.35, 0.05), truckBox: s(p.truck, SEAM, 0.5, 0.05), rackBlue: s(blend(p.accent, p.trim, 0.35), PLAIN, 0.5, 0.2), rackBeam: s("#d9772b", PLAIN, 0.5, 0.15), yellow: s("#e5b022", PLAIN, 0.5, 0.05), hazard: s("#e5b022", HAZARD, 0.6), red: s("#b8352c", PLAIN, 0.45), green: s("#3d8a57", PLAIN, 0.55),
    door: s(blend(p.wallAlt, p.trim, 0.25), SLATS, 0.5, 0.25), doorBlue: s(blend(p.accent, p.trim, 0.45), SLATS, 0.5, 0.15), panes: s(p.glass, PANES, 0.14, 0.15), paint: s(p.roadLine, PLAIN, 0.8), white: s(blend(p.wall, "#ffffff", 0.6), PLAIN, 0.6),
    timber: s(p.timber, WOOD, 0.92), pallet: s(blend(p.timber, p.wall, 0.22), WOOD, 0.95), carton: s(kraft, CARTON, 0.88), kraft: s(kraft, PLAIN, 0.9), blank: s("#ffffff", CARTON, 0.86), tint: s("#ffffff", PLAIN, 0.6),
    board: s("#ffffff", BOARD, 0.9), liner: s(blend(p.glass, "#ffffff", 0.7), PLAIN, 0.3, 0.05),
    leafGold: s(blend(p.cured, "#e8a94f", 0.5), LEAF, 0.85, 0, p.night ? 0.16 : 0), leafRust: s(blend(p.cured, "#b4552a", 0.4), LEAF, 0.9, 0, p.night ? 0.1 : 0),
    leaf: s(p.cured, LEAF, 0.95), leafDeep: s(p.curedDeep, LEAF, 0.95), stem: s(blend(p.cured, p.wall, 0.35), LEAF, 0.95), hedge: s(p.forest, LEAF, 0.95), skin: s("#a9714f", PLAIN, 0.8), vest: s("#ef7a1f", PLAIN, 0.75, 0, p.night ? 0.2 : 0),
    solar: s(blend(p.accent, "#0a1020", 0.74), PLAIN, 0.2, 0.3), windscreen: s(blend(p.glass, "#0c1218", 0.55), PLAIN, 0.12, 0.2), lamp: s(p.windowGlow, PLAIN, 0.4, 0, lamp), screen: s(p.accent, PLAIN, 0.3, 0, p.night ? 1.6 : 0.8), lampRed: s("#e5352b", PLAIN, 0.4, 0, p.night ? 2 : 0.7), skylight: s(p.night ? p.windowGlow : blend(p.glass, "#ffffff", 0.4), SLATS, 0.25, 0, p.night ? 0.45 : 0.04),
  };
}
export type Mat = keyof ReturnType<typeof surfaces>;

const v = new Vector3(), n = new Vector3(), part = new Matrix4(), full = new Matrix4(), quat = new Quaternion(), euler = new Euler(), one = new Vector3(1, 1, 1), from = new Vector3();

/** Lays down bevelled boxes, cylinders, prisms and window grids into one indexed geometry. */
export class Mason {
  private mats: ReturnType<typeof surfaces>;
  private f = new Float32Array(15 * 4096); private count = 0;
  private ix = new Uint32Array(3 * 4096); private ic = 0;
  private base = new Matrix4();
  constructor(readonly p: Palette) { this.mats = surfaces(p); }

  private place(pos: V, rot?: V) { part.compose(from.set(pos[0], pos[1], pos[2]), rot ? quat.setFromEuler(euler.set(rot[0], rot[1], rot[2])) : quat.identity(), one); full.multiplyMatrices(this.base, part); }
  private vert(s: Surface, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number): number {
    if ((this.count + 1) * 15 > this.f.length) { const g = new Float32Array(this.f.length * 2); g.set(this.f); this.f = g; }
    v.set(x, y, z).applyMatrix4(full); n.set(nx, ny, nz).transformDirection(full);
    const f = this.f; let o = this.count * 15;
    f[o++] = v.x; f[o++] = v.y; f[o++] = v.z; f[o++] = n.x; f[o++] = n.y; f[o++] = n.z; f[o++] = s.color.r; f[o++] = s.color.g; f[o++] = s.color.b;
    f[o++] = s.kind; f[o++] = s.rough; f[o++] = s.metal; f[o++] = s.glow; f[o++] = u; f[o] = w;
    return this.count++;
  }
  private tri(a: number, b: number, c: number) {
    if (this.ic + 3 > this.ix.length) { const g = new Uint32Array(this.ix.length * 2); g.set(this.ix); this.ix = g; }
    this.ix[this.ic++] = a; this.ix[this.ic++] = b; this.ix[this.ic++] = c;
  }
  private quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Box centred on `pos`, with a chamfer that catches the light. Bevel 0 for thin or distant parts. */
  box(mat: Mat, size: V, pos: V, bevel = 0.03, rot?: V): this {
    const s = this.mats[mat], r = Math.min(bevel, Math.min(size[0], size[1], size[2]) * 0.4), h = [size[0] / 2, size[1] / 2, size[2] / 2] as const, whole = s.kind === CARTON;
    this.place(pos, rot);
    const q = [0, 0, 0], m = [0, 0, 0];
    for (let a = 0; a < 3; a++) for (const sign of [1, -1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      m[a] = sign; m[b] = 0; m[c] = 0;
      const at: number[] = [];
      for (const [i, j] of CORNERS) {
        q[a] = sign * h[a]!; q[b] = i * (h[b]! - r); q[c] = j * (h[c]! - r);
        // Patterns run level around the walls and follow the long way on top.
        const U = a === 0 ? 2 : 0, W = a === 1 ? 2 : 1;
        at.push(whole ? this.vert(s, q[0]!, q[1]!, q[2]!, m[0]!, m[1]!, m[2]!, q[U]! / h[U]! / 2 + 0.5, q[W]! / h[W]! / 2 + 0.5) : this.vert(s, q[0]!, q[1]!, q[2]!, m[0]!, m[1]!, m[2]!, q[U]! + pos[U]!, q[W]! + pos[W]!));
      }
      if (sign > 0) this.quad(at[0]!, at[1]!, at[2]!, at[3]!); else this.quad(at[3]!, at[2]!, at[1]!, at[0]!);
    }
    if (r < 0.004) return this;
    const flat = s.kind === CARTON || s.kind === HAZARD ? this.plain(s) : s;
    for (let a = 0; a < 3; a++) for (const i of [1, -1]) for (const j of [1, -1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, at: number[] = [];
      m[a] = 0; m[b] = i; m[c] = j;
      for (const [e, side] of EDGE) { q[a] = e * (h[a]! - r); q[b] = i * (h[b]! - (side ? r : 0)); q[c] = j * (h[c]! - (side ? 0 : r)); at.push(this.vert(flat, q[0]!, q[1]!, q[2]!, m[0]!, m[1]!, m[2]!, q[0]! + q[2]! + pos[0] + pos[2], q[1]! + pos[1])); }
      if (i * j < 0) this.quad(at[0]!, at[1]!, at[2]!, at[3]!); else this.quad(at[3]!, at[2]!, at[1]!, at[0]!);
    }
    for (const i of [1, -1]) for (const j of [1, -1]) for (const l of [1, -1]) {
      const a = this.vert(flat, i * h[0], j * (h[1] - r), l * (h[2] - r), i, j, l, 0, 0), b = this.vert(flat, i * (h[0] - r), j * h[1], l * (h[2] - r), i, j, l, 0, 0), c = this.vert(flat, i * (h[0] - r), j * (h[1] - r), l * h[2], i, j, l, 0, 0);
      if (i * j * l > 0) this.tri(a, b, c); else this.tri(c, b, a);
    }
    return this;
  }
  private plain(s: Surface): Surface { return { ...s, kind: PLAIN }; }
  /** Cylinder or cone along Y unless rotated. `r0` is the top radius. */
  cyl(mat: Mat, r0: number, r1: number, h: number, pos: V, rot?: V, seg = 16, open = false): this {
    const s = this.mats[mat], ny = (r1 - r0) / h, len = Math.hypot(1, ny), R = Math.max(r0, r1);
    this.place(pos, rot);
    const start = this.count;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      this.vert(s, c * r0, h / 2, d * r0, c / len, ny / len, d / len, a * R, h / 2 + pos[1]); this.vert(s, c * r1, -h / 2, d * r1, c / len, ny / len, d / len, a * R, -h / 2 + pos[1]);
    }
    for (let i = 0; i < seg; i++) { const a = start + i * 2; this.quad(a, a + 2, a + 3, a + 1); }
    if (open) return this;
    const cap = this.plain(s);
    for (const t of [1, -1]) {
      const r = t > 0 ? r0 : r1;
      if (r < 0.001) continue;
      const c0 = this.count;
      for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; this.vert(cap, Math.cos(a) * r, (t * h) / 2, Math.sin(a) * r, 0, t, 0, Math.cos(a) * r, Math.sin(a) * r); }
      for (let i = 1; i < seg - 1; i++) if (t > 0) this.tri(c0, c0 + i + 1, c0 + i); else this.tri(c0, c0 + i, c0 + i + 1);
    }
    return this;
  }
  /** Squashed sphere, or the top half of one. */
  ball(mat: Mat, r: number, pos: V, squash = 1, half = false, seg = 14): this {
    const s = this.mats[mat], rows = half ? 4 : 8, sweep = half ? Math.PI / 2 : Math.PI, start = this.count;
    this.place(pos);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const b = (j / rows) * sweep, a = (i / seg) * Math.PI * 2, x = Math.sin(b) * Math.cos(a), y = Math.cos(b), z = Math.sin(b) * Math.sin(a), l = Math.hypot(x, y / squash, z);
      this.vert(s, x * r, y * r * squash, z * r, x / l, y / squash / l, z / l, a * r, y * r);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = start + j * (seg + 1) + i, b = a + seg + 1; this.quad(a, a + 1, b + 1, b); }
    return this;
  }
  /** A torn, curled piece of leaf lying along X, seen from both sides. `curl` lifts the ends, `cup` the long edges. */
  scrap(mat: Mat, len: number, width: number, pos: V, rot: V, curl: number, cup: number, seed: number): this {
    const s = this.mats[mat], nu = 6, nv = 2, pts: Vector3[] = [];
    this.place(pos, rot);
    for (let i = 0; i <= nu; i++) for (let j = -1; j <= 1; j++) {
      const u = i / nu - 0.5, ragged = 0.74 + 0.26 * Math.sin(seed * 7.1 + i * 2.3 + j * 1.9), half = (width / 2) * Math.sqrt(Math.max(0.06, 1 - 3.6 * u * u)) * ragged;
      pts.push(new Vector3(u * len, curl * len * u * u * 4 + cup * width * j * j + Math.sin(seed + i * 1.7) * width * 0.06, j * half));
    }
    const at = (i: number, j: number) => pts[Math.max(0, Math.min(nu, i)) * 3 + Math.max(0, Math.min(nv, j))]!, side = new Vector3(), along = new Vector3();
    for (const face of [1, -1]) {
      const start = this.count;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const q = at(i, j), m = side.subVectors(at(i, j + 1), at(i, j - 1)).cross(along.subVectors(at(i + 1, j), at(i - 1, j))).normalize().multiplyScalar(face);
        this.vert(s, q.x, q.y, q.z, m.x, m.y, m.z, q.x * 5 + seed, q.z * 5 + seed * 0.7);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = start + i * 3 + j; if (face > 0) this.quad(a, a + 1, a + 4, a + 3); else this.quad(a, a + 3, a + 4, a + 1); }
    }
    return this;
  }
  /** Round pipe through the points, with rounded elbows. */
  pipe(mat: Mat, r: number, pts: V[], seg = 10): this {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
      const q = new Quaternion().setFromUnitVectors(UP, new Vector3(dx / len, dy / len, dz / len)), e = new Euler().setFromQuaternion(q);
      this.cyl(mat, r, r, len, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], seg, true);
      if (i) this.ball(mat, r * 1.02, a, 1, false, seg);
    }
    return this;
  }
  /** Convex outline in X and Y, stretched along Z by `len` and centred on `pos`. Roof ribs run down the slope. */
  prism(mat: Mat, outline: readonly (readonly [number, number])[], len: number, pos: V, turn = 0, ends: Mat = mat): this {
    const s = this.mats[mat], e = this.mats[ends], k = outline.length;
    let area = 0;
    for (let i = 0; i < k; i++) { const a = outline[i]!, b = outline[(i + 1) % k]!; area += a[0] * b[1] - b[0] * a[1]; }
    const o = area > 0 ? outline : [...outline].reverse();
    this.place(pos, [0, turn, 0]);
    let run = 0;
    for (let i = 0; i < k; i++) {
      const [ax, ay] = o[i]!, [bx, by] = o[(i + 1) % k]!, l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = -(bx - ax) / l, z = len / 2;
      const a = this.vert(s, ax, ay, z, nx, ny, 0, z, run), b = this.vert(s, ax, ay, -z, nx, ny, 0, -z, run), c = this.vert(s, bx, by, -z, nx, ny, 0, -z, run + l), d = this.vert(s, bx, by, z, nx, ny, 0, z, run + l);
      this.quad(a, b, c, d); run += l;
    }
    for (const t of [1, -1]) {
      const c0 = this.count;
      for (const [x, y] of o) this.vert(e, x, y, (t * len) / 2, 0, 0, t, x, y + pos[1]);
      for (let i = 1; i < k - 1; i++) if (t > 0) this.tri(c0, c0 + i, c0 + i + 1); else this.tri(c0, c0 + i + 1, c0 + i);
    }
    return this;
  }
  /** A glazed strip of `nu` by `nv` panes facing local +Z. `pos` is its centre. */
  panes(w: number, h: number, pos: V, nu: number, nv = 1, turn = 0, tilt = 0): this {
    const s = this.mats.panes, seed = Math.floor(Math.abs(pos[0] * 7.3 + pos[1] * 31.7 + pos[2] * 13.1)) % 97;
    this.box("trim", [w + 0.1, h + 0.1, 0.05], pos, 0, [tilt, turn, 0]);
    this.place(pos, [tilt, turn, 0]);
    const a = this.vert(s, -w / 2, -h / 2, 0.035, 0, 0, 1, seed, seed), b = this.vert(s, w / 2, -h / 2, 0.035, 0, 0, 1, seed + nu, seed), c = this.vert(s, w / 2, h / 2, 0.035, 0, 0, 1, seed + nu, seed + nv), d = this.vert(s, -w / 2, h / 2, 0.035, 0, 0, 1, seed, seed + nv);
    this.quad(a, b, c, d);
    return this;
  }
  /** Runs `draw` with every part moved by `pos` and turned around Y. */
  at(pos: V, turn: number, draw: (k: Mason) => void): this {
    const saved = this.base.clone();
    this.base.multiply(new Matrix4().makeRotationY(turn).setPosition(pos[0], pos[1], pos[2]));
    draw(this);
    this.base.copy(saved);
    return this;
  }
  build(): BufferGeometry {
    const g = new BufferGeometry(), f = this.f, c = this.count;
    const pick = (name: string, at: number, size: number) => { const a = new Float32Array(c * size); for (let i = 0; i < c; i++) for (let j = 0; j < size; j++) a[i * size + j] = f[i * 15 + at + j]!; g.setAttribute(name, new BufferAttribute(a, size)); };
    pick("position", 0, 3); pick("normal", 3, 3); pick("color", 6, 3); pick("surf", 9, 4); pick("suv", 13, 2);
    g.setIndex(new BufferAttribute(this.ix.slice(0, this.ic), 1));
    return g;
  }
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, EDGE = [[-1, 1], [-1, 0], [1, 0], [1, 1]] as const, UP = new Vector3(0, 1, 0);

const HEAD = /* glsl */ `
varying vec4 vSurf; varying vec2 vSuv; varying vec3 vLoc;
uniform vec3 uGlow; uniform float uPower, uFill;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`;
const PATTERN = /* glsl */ `
int kind=int(vSurf.x+.5); vec2 q=vSuv, fw=max(fwidth(vSuv),vec2(1e-5)); float shade=1., bu=0., bv=0., rgh=vSurf.y;
vec3 lit=max(diffuseColor.rgb-1.,0.)*1.6; diffuseColor.rgb=min(diffuseColor.rgb,vec3(1.));
lit+=diffuseColor.rgb*vSurf.w;
if(kind==${CORRUGATED}){ float P=.26, f=1.-smoothstep(.16,.5,fw.x/P), a=q.x/P*6.2832; bu=cos(a)*.6*f; shade=1.+sin(a)*.12*f; shade*=.92+.12*vn(vec2(q.x*2.6,q.y*.3)); shade*=1.-.1*(1.-smoothstep(0.,fw.y*1.5+.015,abs(fract(q.y/2.4+.1)-.5)*2.4))*(1.-smoothstep(.2,.8,fw.y)); }
else if(kind==${BRICK}){ vec2 c=q/vec2(.44,.15); float f=1.-smoothstep(.25,.7,fw.y/.15); c.x+=.5*mod(floor(c.y),2.); vec2 b=fract(c); float m=max(step(b.y,.14),step(b.x,.05)); float t=.84+.3*h21(floor(c)+3.1); shade=mix(.97,mix(t,1.35,m),f); bv=(step(b.y,.14)-.5*step(.86,b.y))*.5*f; shade*=.9+.18*vn(q*.8); }
else if(kind==${CONCRETE}){ shade=.9+.18*vn(q*.9); float jx=abs(fract(q.x/3.+.5)-.5)*3., jy=abs(fract(q.y/3.+.5)-.5)*3.; float w=.02; shade*=1.-.22*max((1.-smoothstep(w,w+fw.x*1.5,jx))*w/(w+fw.x),(1.-smoothstep(w,w+fw.y*1.5,jy))*w/(w+fw.y)); }
else if(kind==${SEAM}){ float P=.62, f=1.-smoothstep(.12,.45,fw.x/P), x=fract(q.x/P); float s=smoothstep(0.,.05,x)*(1.-smoothstep(.07,.13,x)); bu=(smoothstep(0.,.03,x)*(1.-smoothstep(.04,.07,x))-smoothstep(.06,.09,x)*(1.-smoothstep(.1,.14,x)))*.9*f; shade=1.+(s*.16-.14*smoothstep(.1,.14,x)*(1.-smoothstep(.15,.28,x)))*f; shade*=.88+.1*vn(vec2(q.x*1.9,q.y*.25))+.09*vn(q*.35); rgh+=.15*vn(q*.7)-.07; }
else if(kind==${PANES}){ vec2 c=fract(q), id=floor(q); vec2 e=min(c,1.-c); vec2 wd=vec2(.035)+fw*.5; float fr=1.-min(smoothstep(wd.x-fw.x*.7,wd.x+fw.x*.7,e.x),smoothstep(wd.y-fw.y*.7,wd.y+fw.y*.7,e.y)); float h=h21(id+.7); float sky=smoothstep(0.,1.,c.y)*.35+vn(q*vec2(.7,1.3))*.35; diffuseColor.rgb=mix(diffuseColor.rgb*(.38+.25*h+sky),vec3(.62,.65,.68)*(.4+uPower*-.1+.6),fr*.85); float on=step(.3,h)*(.45+.65*h21(id+4.3)); lit+=uGlow*uPower*on*(1.-fr)*(.75+.35*c.y); rgh=mix(rgh,.5,fr); }
else if(kind==${LEAF}){ vec2 a=mat2(.8,.6,-.6,.8)*q, b=mat2(.5,-.87,.87,.5)*q; float f=1.-smoothstep(.02,.16,max(fw.x,fw.y)); float m=vn(a*vec2(4.,22.)), o=vn(b*vec2(5.,26.)), g=vn(q*6.); float k=mix(m,o,step(.5,g)); shade=mix(.95,.5+.95*k,f)*(.8+.4*vn(q*2.1)); bu=(m-.5)*1.1*f; bv=(o-.5)*1.1*f; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.15,.95,.7),g); }
else if(kind==${CARTON}){ vec2 e=min(q,1.-q); float f=1.-smoothstep(.05,.3,max(fw.x,fw.y)); shade=mix(.95,mix(.72,1.,smoothstep(0.,.05,min(e.x,e.y))),f)*(.93+.1*vn(q*5.+vLoc.xz)); float tape=1.-smoothstep(.055,.07,abs(q.y-.5)); float s=1.-smoothstep(.0,.012+fw.y,abs(q.y-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb*1.22+.03,vec3(1.)),tape*f*.8); shade*=1.-.25*s*f; vec2 l=abs(q-vec2(.72,.27)); float tag=step(l.x,.15)*step(l.y,.13)*f; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8)*(1.-.75*step(l.x,.11)*max(step(abs(q.y-.32),.014),step(abs(q.y-.24),.035))),tag); }
else if(kind==${WOOD}){ float f=1.-smoothstep(.05,.25,max(fw.x,fw.y)); shade=mix(.95,.72+.42*vn(q*vec2(2.,19.))+.12*vn(q*vec2(.9,3.)),f); }
else if(kind==${HAZARD}){ float s=fract((q.x+q.y)/.42), w=clamp((fw.x+fw.y)/.42,.01,1.); float b=smoothstep(.5-w,.5+w,s)*(1.-smoothstep(1.-w,1.,s)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025),b); }
else if(kind==${SLATS}){ float P=.2, f=1.-smoothstep(.16,.5,fw.y/P), a=fract(q.y/P); bv=(a<.2?-.8:.12)*f; shade=1.-.28*(1.-smoothstep(.0,.16,a))*f; shade*=.94+.1*vn(q*1.3); }
else if(kind==${MESH}){ vec2 c=abs(fract(q/.16)-.5); vec2 g=fw/.16; float a=max(smoothstep(.42-g.x,.42+g.x,c.x),smoothstep(.42-g.y,.42+g.y,c.y)); a=mix(a,.3,smoothstep(.3,.9,max(g.x,g.y))); diffuseColor.a*=a; if(a<.15) discard; }
else if(kind==${BOARD}){ float f=1.-smoothstep(.004,.02,max(fw.x,fw.y)); shade=.93+.08*vn(q*6.)+(.05*vn(q*vec2(9.,170.))-.025+.06*vn(q*90.)-.03)*f; }
else shade=.955+.07*vn(q*1.7);
if(kind>0&&kind<4||kind==${SLATS}) shade*=mix(.78+.14*vn(q*1.4),1.,smoothstep(0.,.8,vLoc.y));
diffuseColor.rgb*=shade;
`;
/** Stands in for reflections: smooth and metal parts pick up sky from above and darken towards the ground. */
const SHEEN = /* glsl */ `
float up=dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)), gloss=vSurf.z*(1.-rgh);
diffuseColor.rgb*=1.+vSurf.z*(up*.5-.12);
totalEmissiveRadiance+=lit+diffuseColor.rgb*(uFill*(.8+.2*up)+gloss*1.1*smoothstep(.35,.9,up)*uFill*2.);
`;
const BUMP = /* glsl */ `
if(bu!=0.||bv!=0.){ vec3 a0=dFdx(-vViewPosition),a1=dFdy(-vViewPosition); vec2 s0=dFdx(vSuv),s1=dFdy(vSuv); float dt=sign(s0.x*s1.y-s1.x*s0.y); vec3 T=(a0*s1.y-a1*s0.y)*dt, B=(a1*s0.x-a0*s1.x)*dt; float tl=length(T), bl=length(B); if(tl>0.&&bl>0.) normal=normalize(normal-T/tl*bu-B/bl*bv); }
`;
/** The one material behind every building. Set `fade` for roofs, whose opacity changes. */
export function surfaceMaterial(p: Palette, fade = false): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, transparent: fade });
  const glow = { value: new Color(p.windowGlow) }, power = { value: p.windowPower }, fill = { value: p.night ? 0.07 : 0.2 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = glow; s.uniforms.uPower = power; s.uniforms.uFill = fill;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 surf; attribute vec2 suv; varying vec4 vSurf; varying vec2 vSuv; varying vec3 vLoc;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf=surf; vSuv=suv; vLoc=position;\n#ifdef USE_INSTANCING\nvLoc=(instanceMatrix*vec4(position,1.)).xyz;\n#endif");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${PATTERN}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${BUMP}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${SHEEN}`);
  };
  m.customProgramCacheKey = () => "valley-surface";
  return m;
}
