// Pure game rules: no React, no three.js.
import mapOverrides from "./map.json";

// map.json (written by the in-game Map Editor, press M) overrides default positions.
const OV = mapOverrides as {
  anchors?: Record<string, { x: number; z: number }>;
  tram?: { from: number; to: number; at: number };
  specials?: unknown[];
  blocks?: Block[];
  island?: { x: number; z: number; r: number };
  zones?: unknown[];
  roads?: unknown[];
  props?: unknown[];
  tramLines?: unknown[];
  rivers?: unknown[];
  ramps?: unknown[];
  shops?: unknown[];
  stalls?: unknown[];
  rinks?: unknown[];
  walkers?: unknown[];
  storms?: unknown[];
  castle?: { x: number; z: number };
  charlesBridge?: { x: number; z: number };
  farbank?: unknown[];
};
const ov = (name: string, d: { x: number; z: number }): { x: number; z: number } => OV.anchors?.[name] ?? d;

// Regular (procedural) buildings now live in map.json so the editor can move them.
export type Block = { x: number; z: number; w: number; d: number; h: number; color: string; style: string; rot?: number };
export const BLOCKS: Block[] = OV.blocks ?? [];

export const WALK = 7;
export const SPRINT = 13;
export const TURN = 2.8;
// Timer for the run (M&S exit → theatre). 75s - a relaxed but still-ticking dash.
export const RUN_SECONDS = 75;
export const PICK_RADIUS = 2.6;
export const INTERACT_RADIUS = 3.2;

// World scaled bigger so the streets feel long. 300 m ≈ 75 u, 600 m ≈ 150 u.
export const SCALE = 0.25; // game units per metre

export type Vec = { x: number; z: number };
export type ItemId = "cookies" | "coffee" | "suit";
export type Stage = "intro" | "pick-location" | "shopping" | "inside" | "run" | "failed" | "won";
export type Room = "bakery" | "shop";

// --- Outdoor route (player walks SOUTH = +z; "left" = +x, "right" = -x) ---
// Walkable zones + road surfaces come from map.json (editable in the Map Editor).
export type Zone = { x0: number; x1: number; z0: number; z1: number };
export type Road = { x: number; z: number; w: number; d: number; kind: "road" | "pavement"; cr?: number };
const DEFAULT_ZONES: Zone[] = [
  { x0: -14, x1: 22, z0: -94, z1: 66 },
  { x0: -14, x1: 156, z0: 54, z1: 66 },
  { x0: -82, x1: 2, z0: 54, z1: 66 },
  { x0: 132, x1: 156, z0: 38, z1: 66 },
];
export const ZONES: Zone[] = (OV.zones as Zone[] | undefined) ?? DEFAULT_ZONES;
export const ROADS: Road[] = (OV.roads as Road[] | undefined) ?? [];
// Edited road surfaces can extend beyond the original mission corridor.
// Their visible asphalt must remain walkable instead of ending at a phantom wall.
export const ROAD_ZONES: Zone[] = ROADS.filter((r) => r.kind === "road").map((r) => ({
  x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2,
}));
export type Prop = { type: "tree" | "bench" | "lamp"; x: number; z: number; ry?: number };
export const PROPS: Prop[] = (OV.props as Prop[] | undefined) ?? [];
export type River = { x: number; z: number; w: number; d: number };
export const RIVERS: River[] = (OV.rivers as River[] | undefined) ?? [{ x: 230, z: 60, w: 150, d: 320 }];
// Ground-floor shopfronts (bar/bank/atm/shop) - placed freely or attached to a building facade.
export type Shop = { x: number; z: number; ry: number; label: string; color: string };
export const SHOPS: Shop[] = (OV.shops as Shop[] | undefined) ?? [
  { x: 22, z: -66, ry: -Math.PI / 2, label: "BAR", color: "#b4302a" },
  { x: 22, z: -30, ry: -Math.PI / 2, label: "LÉKÁRNA", color: "#1f6f4a" },
  { x: 22, z: 6, ry: -Math.PI / 2, label: "ČSOB BANKA", color: "#b4302a" },
  { x: 22, z: 42, ry: -Math.PI / 2, label: "POTRAVINY", color: "#1f6f4a" },
  { x: -13, z: -54, ry: Math.PI / 2, label: "ATM", color: "#2a5f8f" },
  { x: -13, z: -18, ry: Math.PI / 2, label: "KAVÁRNA", color: "#b4302a" },
  { x: -13, z: 30, ry: Math.PI / 2, label: "KNIHY", color: "#2a5f8f" },
];

// Christmas-market stalls (editable in the Map Editor).
export type Stall = { x: number; z: number; ry: number; goods: string; sign: string; say: string; canopy: string; vendor: string };
const QR = Math.PI / 2;
export const STALLS: Stall[] = (OV.stalls as Stall[] | undefined) ?? [
  { x: -9, z: 0, ry: -QR, goods: "wine", sign: "SVAŘÁK", say: "¿Svařák? ¡Vino caliente, lásko!", canopy: "#b4302a", vendor: "#7a2d22" },
  { x: -9, z: 9, ry: -QR, goods: "trdelnik", sign: "TRDELNÍK", say: "Trdelník, čerstvý!", canopy: "#1f6f4a", vendor: "#245a3a" },
  { x: -9, z: 18, ry: -QR, goods: "klobasa", sign: "KLOBÁSA A CHLÉB", say: "Klobása s chlebem? ¡Bien grande!", canopy: "#c9a05a", vendor: "#5a3620" },
  { x: -9, z: 27, ry: -QR, goods: "cocoa", sign: "HORKÁ ČOKOLÁDA", say: "Bombardino nebo horká čokoláda?", canopy: "#2a5f8f", vendor: "#3a4a7a" },
  { x: 17, z: 0, ry: QR, goods: "gingerbread", sign: "PERNÍK", say: "¡Veselé Vánoce! ¿Pan de jengibre?", canopy: "#1f6f4a", vendor: "#5a3d6a" },
  { x: 17, z: 9, ry: QR, goods: "ornaments", sign: "OZDOBY", say: "¡Adornos hechos a mano aquí!", canopy: "#b4302a", vendor: "#8a5a2a" },
  { x: 17, z: 18, ry: QR, goods: "globes", sign: "RUKAVICE & GLÓBY", say: "¡Guantes calientitos, bolas de nieve!", canopy: "#8a5aa0", vendor: "#2a5f8f" },
  { x: 17, z: 27, ry: QR, goods: "chestnuts", sign: "KAŠTANY", say: "¡Castañas asadas, para entrar en calor!", canopy: "#b4302a", vendor: "#3a4a7a" },
  { x: 40, z: 50, ry: 0, goods: "chestnuts", sign: "KAŠTANY", say: "Horké kaštany!", canopy: "#1f6f4a", vendor: "#7a2d22" },
  { x: 62, z: 50, ry: 0, goods: "wine", sign: "SVAŘÁK", say: "¡Svařák para calentar el camino!", canopy: "#b4302a", vendor: "#2a5f8f" },
  { x: 108, z: 50, ry: 0, goods: "trdelnik", sign: "TRDELNÍK", say: "¿Uno para el teatro?", canopy: "#b4302a", vendor: "#245a3a" },
  { x: 126, z: 50, ry: 0, goods: "ornaments", sign: "OZDOBY", say: "Ozdoby, krásné!", canopy: "#1f6f4a", vendor: "#5a3d6a" },
];

// Ice rinks (with a penguin ticket-taker) - editable in the Map Editor.
export type Rink = { x: number; z: number };
export const RINKS: Rink[] = (OV.rinks as Rink[] | undefined) ?? [{ x: 82, z: 34 }];

// Outdoor pedestrians, each pacing a path a→b (editable in the Map Editor).
export type Walker = { ax: number; az: number; bx: number; bz: number; shirt: string; pants: string; hair: string; speed: number };
export const WALKERS: Walker[] = (OV.walkers as Walker[] | undefined) ?? [
  { ax: -13, az: -62, bx: -13, bz: -40, shirt: "#7a2d22", pants: "#2e333b", hair: "#2a1c12", speed: 1.1 },
  { ax: 22, az: -58, bx: 22, bz: -36, shirt: "#245a3a", pants: "#3a2f24", hair: "#4a3020", speed: 0.9 },
  { ax: -13, az: 34, bx: -13, bz: 56, shirt: "#3a4a7a", pants: "#2e333b", hair: "#2a1c12", speed: 1.2 },
  { ax: 22, az: 36, bx: 22, bz: 58, shirt: "#8a5a2a", pants: "#39414d", hair: "#5a4020", speed: 1.0 },
  { ax: 4, az: 32, bx: 4, bz: 48, shirt: "#b58aa0", pants: "#39414d", hair: "#3b2717", speed: 0.8 },
  { ax: 30, az: 64, bx: 70, bz: 64, shirt: "#7a2d22", pants: "#2e333b", hair: "#2a1c12", speed: 1.1 },
  { ax: 80, az: 64, bx: 120, bz: 64, shirt: "#245a3a", pants: "#3a2f24", hair: "#4a3020", speed: 0.9 },
  { ax: 50, az: 57, bx: 100, bz: 57, shirt: "#3a4a7a", pants: "#2e333b", hair: "#5a4020", speed: 1.3 },
  { ax: 100, az: 57, bx: 140, bz: 57, shirt: "#8a5a2a", pants: "#39414d", hair: "#2a1c12", speed: 1.0 },
];

// Snowstorm "don't go this way" regions - rectangles. Entering one freezes you back.
export type Storm = { x0: number; x1: number; z0: number; z1: number };
export const STORMS: Storm[] = (OV.storms as Storm[] | undefined) ?? [{ x0: -82, x1: -2, z0: 52, z1: 68 }];
// Prague Castle + Charles Bridge backdrop position (editable in the Map Editor).
export const CASTLE = OV.castle ?? { x: 470, z: -40 };
export const CHARLES_BRIDGE = OV.charlesBridge ?? { x: 470, z: 0 };
// Far-bank buildings across the river (editable: position, size, height, count).
export type FarB = { x: number; z: number; w: number; h: number; church?: boolean };
export const FARBANK: FarB[] = (OV.farbank as FarB[] | undefined) ?? (() => {
  const b: FarB[] = [];
  // mostly uniform low houses - max 4 floors (~12u); a rare church breaks the line
  for (let i = 0; i < 20; i++) {
    const row = i % 5, col = Math.floor(i / 5);
    const church = i % 7 === 0 && col > 0;
    b.push({ x: 492 + col * 11, z: -24 + row * 11, w: 8 + (i % 2), h: church ? 16 : 9 + (i % 2) * 3, church });
  }
  return b;
})();
export const inStormRect = (p: Vec, m = 0) => STORMS.some((r) => p.x >= r.x0 - m && p.x <= r.x1 + m && p.z >= r.z0 - m && p.z <= r.z1 + m);

// --- Interior walkable zones (two rooms joined by a doorway). Local interior coords. ---
export const INSIDE_ZONES = [
  { x0: -16, x1: 16, z0: -14, z1: 2 }, // bakery room (north)
  { x0: -5, x1: 5, z0: 2, z1: 6 }, // doorway between rooms
  { x0: -16, x1: 16, z0: 6, z1: 22 }, // shop + fitting room (south)
];

export function activeZones(stage: Stage) {
  return stage === "inside" ? INSIDE_ZONES : [...ZONES, ...ROAD_ZONES, ...RAMP_ZONES];
}

// Outdoor anchors (defaults; map.json may override any of them).
export const STATUE: Vec = ov("STATUE", { x: 0, z: -90 });
export const START: Vec = ov("START", { x: 6, z: -74 });
export const MUSEUM: Vec = ov("MUSEUM", { x: 0, z: -106 });
export const MS_SHOP: Vec = ov("MS_SHOP", { x: 16, z: -15 });
export const MS_DOOR: Vec = ov("MS_DOOR", { x: 12, z: -15 });
export const JUNCTION: Vec = ov("JUNCTION", { x: 0, z: 60 });
export const STORM: Vec = ov("STORM", { x: -72, z: 60 });
export const ROUNDABOUT: Vec = ov("ROUNDABOUT", { x: 78, z: 60 });
export const RIVER_X = 170;
export const BRIDGE: Vec = ov("BRIDGE", { x: 162, z: 60 });

export const ITEMS: { id: ItemId; label: string }[] = [
  { id: "cookies", label: "Galletas" },
  { id: "coffee", label: "Café" },
  { id: "suit", label: "Traje" },
];

export const THEATRE: Vec = ov("THEATRE", { x: 144, z: 46 });

// --- Tram lines: each is a polyline of waypoints the tram follows (so it can turn),
// with a line number, colour and speed. Editable in the Map Editor (map.json `tramLines`).
export type TramLine = { num: number; color: string; speed: number; pts: Vec[] };
const OLD_TRAM = OV.tram ?? { from: 20, to: 146, at: 52 };
export const TRAM_LINES: TramLine[] =
  (OV.tramLines as TramLine[] | undefined) ??
  [{ num: 22, color: "#c2302a", speed: 9, pts: [{ x: OLD_TRAM.from, z: OLD_TRAM.at }, { x: OLD_TRAM.to, z: OLD_TRAM.at }] }];

const lineLen = (pts: Vec[]) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z); return L; };

/** Position + heading of a tram at time t along its polyline (ping-pong back and forth). */
export function tramPosOn(line: TramLine, t: number): { x: number; z: number; heading: number } {
  const pts = line.pts;
  if (pts.length < 2) return { x: pts[0]?.x ?? 0, z: pts[0]?.z ?? 0, heading: 0 };
  const total = Math.max(1, lineLen(pts));
  // ping-pong param 0..1 along the path
  const u = (Math.sin(t * (line.speed / total) - Math.PI / 2) + 1) / 2;
  let dist = u * total;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist <= seg || i === pts.length - 1) {
      const k = seg ? dist / seg : 0;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, heading: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    dist -= seg;
  }
  const last = pts[pts.length - 1]!;
  return { x: last.x, z: last.z, heading: 0 };
}

// Back-compat shims used by the quay-wall gap in Scene.
export const TRAM = { from: OLD_TRAM.from, to: OLD_TRAM.to, at: TRAM_LINES[0]?.pts[0]?.z ?? OLD_TRAM.at };
export const ISLAND = OV.island ?? { x: 224, z: 58, r: 16 };

// --- Walkable entrance ramps (approximate "stairs you can climb"). Inside the
// footprint the hero's Y rises linearly from 0 at `zLow` to `top` at `zHigh`
// (zLow/zHigh are z-coords; they may be in either order). Flat x/z movement. ---
export type Ramp = { x0: number; x1: number; zLow: number; zHigh: number; top: number };
export const RAMPS: Ramp[] = (OV.ramps as Ramp[] | undefined) ?? [
  // Museum steps: ground at the square side, top just in front of the colonnade
  { x0: MUSEUM.x - 11, x1: MUSEUM.x + 11, zLow: MUSEUM.z + 14, zHigh: MUSEUM.z + 9, top: 1.8 },
  // Theatre forecourt steps: top at the entrance (smaller z)
  { x0: THEATRE.x - 4, x1: THEATRE.x + 4, zLow: THEATRE.z, zHigh: THEATRE.z - 8, top: 1.6 },
];
export const RAMP_ZONES: Zone[] = RAMPS.map((r) => ({ x0: r.x0, x1: r.x1, z0: Math.min(r.zLow, r.zHigh), z1: Math.max(r.zLow, r.zHigh) }));
/** Visual ground height at (x,z): 0 except on a ramp, where it slopes to `top`. */
export function heightAt(x: number, z: number): number {
  for (const r of RAMPS) {
    const z0 = Math.min(r.zLow, r.zHigh), z1 = Math.max(r.zLow, r.zHigh);
    if (x >= r.x0 && x <= r.x1 && z >= z0 && z <= z1) {
      const k = (z - r.zLow) / (r.zHigh - r.zLow); // 0 at zLow → 1 at zHigh
      return r.top * Math.max(0, Math.min(1, k));
    }
  }
  return 0;
}

// --- Interior interaction anchors (interior coords) ---
export const BAKERY_SHELF: Vec = { x: -10, z: -8 }; // interact point, in front of the case
export const COFFEE_BAR: Vec = { x: 10, z: -8 };
export const SUIT_RACK: Vec = { x: -12, z: 14 }; // interact point, in front of the suit shelves
export const FITTING_ROOM: Vec = { x: 12, z: 18 }; // booth to try it on (decor)
export const EXIT_DOOR: Vec = { x: 0, z: 21 };
export const INSIDE_START: Vec = { x: 4, z: 8 };

// --- Location pick: only Marks & Spencer is correct. ---
export type ShopChoice = { id: string; label: string; correct: boolean };
export const SHOP_CHOICES: ShopChoice[] = [
  { id: "tesco", label: "Tesco", correct: false },
  { id: "albert", label: "Albert", correct: false },
  { id: "zabka", label: "Žabka (potraviny)", correct: false },
  { id: "ms", label: "Marks & Spencer", correct: true },
];

// --- Sweets shelf: pick BOTH correct ones (his fav + hers). ---
export type Sweet = { id: string; label: string; correct: boolean };
export const SWEETS: Sweet[] = [
  { id: "pistachio-croissant", label: "Cronut de frambuesa y crema de limón", correct: true }, // his fav
  { id: "sprinkle-muffin", label: "Muffin con chispas", correct: false },
  { id: "pudding", label: "Pudding", correct: false },
  { id: "vanilla-icecream", label: "Helado de vainilla", correct: false },
  { id: "white-choc-lemon", label: "Galletas de chocolate blanco y limón", correct: true }, // hers
  { id: "choco-bar", label: "Chocolatina", correct: false },
];
export const CORRECT_SWEETS = SWEETS.filter((s) => s.correct).map((s) => s.id);

// --- Coffee minigame: perform the steps in this exact order on the La Marzocco. ---
export const COFFEE_STEPS = [
  "Moler los granos",
  "Prensar el café molido",
  "Colocar el portafiltro",
  "Extraer el shot",
  "Espumar la leche",
  "Ponte creativo con el art latte",
];

/** A wrong action keeps the completed preparation; only the next step advances. */
export function advanceCoffeeStep(completed: number, stepIndex: number): number {
  if (!Number.isInteger(completed) || completed < 0 || completed >= COFFEE_STEPS.length) return completed;
  return stepIndex === completed ? completed + 1 : completed;
}

// --- Suit menu: one sharp choice is right for date night. ---
export type Suit = { id: string; label: string; good: boolean };
export const SUITS: Suit[] = [
  { id: "navy", label: "Elegante traje azul marino", good: true },
  { id: "tweed", label: "Saco de tweed marrón", good: false },
  { id: "loud", label: "Blazer llamativo de leopardo", good: false },
  { id: "tracksuit", label: "Pants cómodo", good: false },
];

export function inZones(p: Vec, zones = ZONES) {
  return zones.some((r) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1);
}

// Solid obstacles (circles) the hero cannot walk through: statue, trees, buildings,
// tables, NPCs, the roundabout, etc. Scene.tsx renders these same positions.
export type Circle = { x: number; z: number; r: number };
// Oriented box obstacle (buildings): center, half-extents, rotation. Using the true footprint
// (not a circumscribed circle) means a wide-but-shallow building blocks only its real wall,
// leaving the free street beside it walkable - no phantom wall across the corridor.
export type Box = { x: number; z: number; hw: number; hd: number; rot: number };
export const OBSTACLE_BOXES: Box[] = (() => {
  const boxes: Box[] = [];
  // regular buildings (from map.json → BLOCKS) get a box collider ONLY where the building
  // actually reaches into a walkable zone. Buildings sitting just outside stay visual-only.
  const touchesZone = (x: number, z: number, r: number) =>
    activeZones("shopping").some((zn) => x + r > zn.x0 && x - r < zn.x1 && z + r > zn.z0 && z - r < zn.z1);
  for (const b of BLOCKS) {
    const r = Math.hypot(b.w, b.d) / 2 + 0.5; // circumscribed radius, for the cheap zone test only
    if (touchesZone(b.x, b.z, r)) boxes.push({ x: b.x, z: b.z, hw: b.w / 2 + 0.5, hd: b.d / 2 + 0.5, rot: b.rot ?? 0 });
  }
  // special/named buildings (from map.json) - same box treatment, so they move with the building
  for (const s of (OV.specials ?? []) as { x: number; z: number; w?: number; d?: number; ry?: number }[]) {
    boxes.push({ x: s.x, z: s.z, hw: (s.w ?? 12) / 2 + 0.5, hd: (s.d ?? 11) / 2 + 0.5, rot: s.ry ?? 0 });
  }
  // ice rinks are solid (can't walk onto OR across the ice). One box matching the rink's true
  // 20×14 visual footprint - NOT a bleeding circle grid, which used to over-cover by ~1.4u on
  // every side and wall off the whole street beside the rink.
  for (const r of RINKS) {
    boxes.push({ x: r.x, z: r.z, hw: 10, hd: 7, rot: 0 });
  }
  // Match the narrow visible construction fence, rather than circles spilling into the road.
  boxes.push({ x: BRIDGE.x - 10, z: BRIDGE.z, hw: 0.6, hd: 4.6, rot: 0 });
  return boxes;
})();
export const OBSTACLES: Circle[] = (() => {
  const o: Circle[] = [];
  o.push({ x: STATUE.x, z: STATUE.z, r: 3.5 }); // statue plinth
  o.push({ x: ROUNDABOUT.x, z: ROUNDABOUT.z, r: 3.8 }); // raised island, not the flat road ring
  // street-1 median trees
  for (const z of [-78, -30, 42]) for (const d of [-4, 4]) o.push({ x: 4, z: z + d, r: 0.55 });
  // placed props: trees are solid, benches are low enough to ignore
  for (const p of (OV.props ?? []) as { type: string; x: number; z: number }[]) {
    if (p.type === "tree") o.push({ x: p.x, z: p.z, r: 0.55 });
  }
  // Christmas market: big tree + stalls are solid (stalls from map.json)
  o.push({ x: 4, z: -14, r: 3.4 }); // Christmas tree
  for (const s of STALLS) {
    o.push({ x: s.x, z: s.z, r: 2.2 }); // the stall counter itself
    // the vendor stands in front of the counter (local offset z=+2.6, rotated by the
    // stall's ry) - a solid NPC so you can't walk through them
    o.push({ x: s.x + Math.sin(s.ry) * 2.6, z: s.z + Math.cos(s.ry) * 2.6, r: 0.6 });
  }
  // Moving pedestrians are visual: their entire route must not become stationary obstacles.
  // (ice rinks are handled as exact box colliders in OBSTACLE_BOXES, above)
  // HARD RIVER BARRIER - a solid wall of colliders along the near (west) bank of every river,
  // so Marco can NEVER cross to the far bank, even if a walkable zone is widened in the editor.
  for (const rv of RIVERS) {
    const edge = rv.x - rv.w / 2 - 1.5; // just in front of the west embankment
    for (let z = rv.z - rv.d / 2; z <= rv.z + rv.d / 2; z += 3) o.push({ x: edge, z, r: 2.2 });
  }
  return o;
})();

// Interior solids: display case, oven, counters, coffee bar, café tables, racks,
// suit shelf, fitting booth, and the standing NPCs. Aisles left open for the player.
export const INSIDE_OBSTACLES: Circle[] = [
  // bakery display case (wide) + oven + back counter (west room)
  { x: -12, z: -11, r: 1.6 }, { x: -10, z: -11, r: 1.6 }, { x: -8, z: -11, r: 1.6 },
  { x: -9, z: -14, r: 2 }, // oven
  { x: -13, z: -8, r: 2 }, // back counter
  // coffee bar (wide, east room)
  { x: 7, z: -11, r: 1.8 }, { x: 10, z: -11, r: 1.8 }, { x: 13, z: -11, r: 1.8 },
  // café tables
  { x: 5, z: -3, r: 1 }, { x: 13, z: -3, r: 1 }, { x: 6, z: 0.5, r: 1 }, { x: 13, z: 0.5, r: 1 },
  // split wall between bakery & café (x=0, z -15..-4)
  { x: 0, z: -13, r: 1 }, { x: 0, z: -10, r: 1 }, { x: 0, z: -7, r: 1 },
  // clothing: rails + suit shelf + folded tables (south room)
  { x: -13, z: 9, r: 1.6 }, { x: 0, z: 9, r: 1.6 }, { x: 9, z: 9, r: 1.6 },
  { x: -12, z: 12, r: 1.8 }, // suit shelf
  { x: -8, z: 9.5, r: 1.3 }, { x: 2.5, z: 12, r: 1.3 }, { x: 13, z: 12, r: 1.3 },
  { x: 12, z: 18, r: 2.2 }, // fitting booth
  // static people - the moving shoppers stay non-solid so they never trap themselves
  { x: -10, z: -13, r: 0.5 }, // waitress
  { x: 12, z: 15.5, r: 0.5 }, // menswear shopper (now by the fitting room)
  { x: 12.5, z: -13, r: 0.5 }, // barista (COFFEE_BAR + offset)
  { x: 9, z: -8.2, r: 0.5 }, // customer at the bar
  { x: -2, z: 12, r: 0.5 }, // womenswear shopper
];

function inBox(p: Vec, b: Box) {
  const dx = p.x - b.x, dz = p.z - b.z;
  const s = Math.sin(b.rot), c = Math.cos(b.rot);
  // rotate the point into the box's local frame, then test the axis-aligned extents
  const lx = dx * c + dz * s, lz = -dx * s + dz * c;
  return Math.abs(lx) < b.hw && Math.abs(lz) < b.hd;
}

function blocked(p: Vec, obstacles: Circle[], boxes: Box[] = []) {
  if (obstacles.some((c) => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r)) return true;
  return boxes.some((b) => inBox(p, b));
}

export function constrain(prev: Vec, next: Vec, zones = ZONES, obstacles: Circle[] = [], boxes: Box[] = []) {
  const ok = (p: Vec) => inZones(p, zones) && !blocked(p, obstacles, boxes);
  if (ok(next)) return next;
  if (ok({ x: next.x, z: prev.z })) return { x: next.x, z: prev.z }; // slide along z-wall
  if (ok({ x: prev.x, z: next.z })) return { x: prev.x, z: next.z }; // slide along x-wall
  return prev;
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

export type GameState = {
  stage: Stage;
  pos: Vec;
  heading: number;
  speed: number;
  got: Record<ItemId, boolean>;
  cookiesPicked: string[];
  suitId: string | null;
  timeLeft: number;
  toast: string;
  toastT: number;
  freezing: number; // 0..1 snowstorm chill when heading down the wrong (right) street
  clock: number; // seconds elapsed (drives the tram position for collision)
};

export function newGame(): GameState {
  return {
    stage: "intro",
    pos: { ...START },
    heading: 0, // facing south (+z)
    speed: 0,
    got: { cookies: false, coffee: false, suit: false },
    cookiesPicked: [],
    suitId: null,
    timeLeft: RUN_SECONDS,
    toast: "",
    toastT: 0,
    freezing: 0,
    clock: 0,
  };
}

export type Input = { fwd: number; turn: number; sprint: boolean; paused?: boolean };

export function step(s: GameState, inp: Input, dt: number) {
  if (inp.paused) { s.speed = 0; return; }
  s.toastT = Math.max(0, s.toastT - dt);
  s.clock += dt; // always advancing, so the tram keeps rolling in every stage
  // Movement is allowed outdoors (shopping / run) and indoors (inside).
  if (s.stage !== "shopping" && s.stage !== "run" && s.stage !== "inside") {
    s.speed = 0;
    return;
  }
  const zones = activeZones(s.stage);
  const obstacles = s.stage === "inside" ? INSIDE_OBSTACLES : OBSTACLES;
  const boxes = s.stage === "inside" ? [] : OBSTACLE_BOXES;
  s.heading += inp.turn * TURN * dt;
  const target = inp.fwd * (inp.sprint ? SPRINT : WALK);
  s.speed += (target - s.speed) * (1 - Math.exp(-10 * dt));
  const next = {
    x: s.pos.x + Math.sin(s.heading) * s.speed * dt,
    z: s.pos.z + Math.cos(s.heading) * s.speed * dt,
  };
  s.pos = constrain(s.pos, next, zones, obstacles, boxes);

  // === Hazards apply the WHOLE time Marco is outdoors (shopping AND run), not just the run. ===
  if (s.stage === "shopping" || s.stage === "run") {
    // Any tram is deadly. The car is a long box (≈2.2 wide × 7 long) moving along its heading,
    // so we test the hero against an ORIENTED box, not a tiny point-box: project the hero's
    // offset onto the tram's along/across axes and check the real half-extents (+ a little slack).
    // We sweep a few points between where Marco was and where he's heading (`next`) so a fast
    // diagonal crossing can't tunnel between frames, and test every wagon.
    const HALF_LONG = 4.0, HALF_WIDE = 1.9; // car half-length/width + slack (hero radius)
    const hitsTram = (p: Vec, tp: { x: number; z: number; heading: number }) => {
      const dx = p.x - tp.x, dz = p.z - tp.z;
      const sinH = Math.sin(tp.heading), cosH = Math.cos(tp.heading);
      const along = dx * sinH + dz * cosH;   // distance along the car
      const across = dx * cosH - dz * sinH;  // distance across the car
      return Math.abs(along) < HALF_LONG && Math.abs(across) < HALF_WIDE;
    };
    for (const line of TRAM_LINES) {
      const offsets = line.num === 22 ? [0, -1.8] : [0];
      for (const off of offsets) {
        const tp = tramPosOn(line, s.clock + off);
        // swept samples from prev pos → attempted next
        let dead = false;
        for (let k = 0; k <= 4; k++) {
          const q = { x: s.pos.x + (next.x - s.pos.x) * (k / 4), z: s.pos.z + (next.z - s.pos.z) * (k / 4) };
          if (hitsTram(q, tp)) { dead = true; break; }
        }
        if (dead) {
          s.toast = `SPLAT! Tram ${line.num} got you...`;
          s.toastT = 3;
          s.stage = "failed";
          return;
        }
      }
    }
    // Snowstorm "don't go this way" regions. Trigger on pos OR the attempted `next` with a small
    // margin - map-editor storms often only clip the walkable zone in a thin sliver, and
    // constrain() keeps Marco's body just outside it; pressing INTO the storm must still count.
    const inStorm = inStormRect(s.pos, 1) || inStormRect(next, 1);
    if (inStorm) {
      // Immediate, unmistakable response: the moment Marco touches ANY storm he gets the
      // "too cold" dialog and is shoved straight back to a safe point. (The old gradual
      // ~1s freeze-ramp let a player brush the edge and steer away before anything showed.)
      // Shove-back target depends on the stage: back toward the start while shopping, back to
      // the junction during the run, so he never lands far from where he actually is.
      const safe = s.stage === "run" ? JUNCTION : START;
      s.freezing = 1; // full chill flash for the vignette (fades out from the reset point below)
      s.pos = { x: safe.x, z: safe.z };
      s.heading = s.stage === "run" ? Math.PI / 2 : 0;
      s.speed = 0;
      s.toast = "It's too cold to walk around! Turn back the other way!";
      s.toastT = 3;
    } else {
      s.freezing = Math.max(0, s.freezing - dt * 1.5);
    }
  }

  if (s.stage === "shopping") {
    // Outdoor stage: walk to the M&S door to go inside.
    if (dist(s.pos, MS_DOOR) < PICK_RADIUS) enterShop(s);
  } else if (s.stage === "run") {
    s.timeLeft -= dt;
    if (dist(s.pos, THEATRE) < 4) s.stage = "won";
    else if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      s.stage = "failed";
    }
  }
  // "inside" movement has no automatic triggers - interactions are explicit.
}

// --- Pure stage transitions / interactions (called from the UI) ---

export function beginShopping(s: GameState) {
  s.stage = "pick-location";
}

/** Returns true if this was the correct shop (and advances to the outdoor approach). */
export function pickLocation(s: GameState, id: string): boolean {
  const choice = SHOP_CHOICES.find((c) => c.id === id);
  if (!choice?.correct) return false;
  s.stage = "shopping";
  return true;
}

export function enterShop(s: GameState) {
  s.stage = "inside";
  s.pos = { ...INSIDE_START };
  s.heading = Math.PI; // face north, toward the bakery
  s.speed = 0;
}

/** Toggle a sweet in/out of the current selection. Returns the new selected state. */
export function toggleSweet(s: GameState, id: string): boolean {
  if (!SWEETS.some((x) => x.id === id)) return false;
  const i = s.cookiesPicked.indexOf(id);
  if (i === -1) { s.cookiesPicked.push(id); return true; }
  s.cookiesPicked.splice(i, 1);
  return false;
}

/** Confirm the current selection. Correct only if it's exactly the two right sweets. */
export function confirmSweets(s: GameState): boolean {
  const sel = s.cookiesPicked;
  const ok = sel.length === CORRECT_SWEETS.length && CORRECT_SWEETS.every((c) => sel.includes(c));
  if (ok) s.got.cookies = true;
  return ok;
}

export function finishCoffee(s: GameState) {
  s.got.coffee = true;
}

/** Pick a suit. Returns true if it's the sharp date-night choice. */
export function pickSuit(s: GameState, id: string): boolean {
  const suit = SUITS.find((x) => x.id === id);
  if (!suit?.good) return false;
  s.suitId = id;
  s.got.suit = true;
  return true;
}

export const allItemsDone = (s: GameState) => ITEMS.every((i) => s.got[i.id]);

/** Leave the shop. If every mission is done, start the timed run; otherwise stay inside. */
export function exitShop(s: GameState): boolean {
  if (!allItemsDone(s)) return false;
  s.stage = "run";
  s.timeLeft = RUN_SECONDS;
  s.pos = { ...MS_DOOR };
  s.heading = 0; // face south down the street toward the junction
  s.speed = 0;
  return true;
}

export function retryRun(s: GameState) {
  s.stage = "run";
  s.timeLeft = RUN_SECONDS;
  s.pos = { x: MS_DOOR.x, z: MS_DOOR.z };
  s.heading = 0; // face south toward the junction
}

export function objective(s: GameState): Vec | null {
  if (s.stage === "shopping") return MS_DOOR;
  if (s.stage === "inside") {
    if (!s.got.cookies) return BAKERY_SHELF;
    if (!s.got.coffee) return COFFEE_BAR;
    if (!s.got.suit) return SUIT_RACK;
    return EXIT_DOOR;
  }
  if (s.stage === "run") return THEATRE;
  return null;
}
