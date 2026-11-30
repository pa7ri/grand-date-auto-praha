import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Environment, Lightformer, Text } from "@react-three/drei";
import * as THREE from "three";
import {
  BAKERY_SHELF, COFFEE_BAR, EXIT_DOOR, FITTING_ROOM, SUIT_RACK, MS_DOOR, MS_SHOP, MUSEUM, STATUE,
  JUNCTION, STORMS, ROUNDABOUT, RIVER_X, BRIDGE, TRAM_LINES, ISLAND, BLOCKS, ROADS, RIVERS, PROPS, SHOPS, STALLS, RINKS, WALKERS, CASTLE, CHARLES_BRIDGE, FARBANK, tramPosOn, heightAt, SWEETS, THEATRE, ZONES, OBSTACLES, type TramLine,
  step, type GameState, type Input, type Vec,
} from "./logic";
import mapData from "./map.json";

function makeTex(draw: (c: CanvasRenderingContext2D) => void, rx: number, ry: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Prague pastel Baroque palette (dusty pink, mint, ochre, pale blue, cream, sage, gold).
// (building colours now live in map.json; kept here only as a reference swatch set)
const FACADES = ["#c9a7b0", "#a8c0b2", "#e2cf9e", "#aebccf", "#e8ddc8", "#9fb59a", "#d8b878"];
void FACADES;

// --- Marks & Spencer interior palette (minimal: brand green + warm neutrals) ---
const MS = {
  green: "#00543c", // M&S brand green
  greenSoft: "#3c7a5e",
  wall: "#f3efe6", // warm off-white
  wallTrim: "#e7e0d2",
  wood: "#c8a877", // light shop-fit wood
  woodDark: "#8a6a44",
  stone: "#ded6c6",
  cream: "#faf6ec",
  brass: "#c79a3a",
  glass: "#cfe0e6",
};

// Signage text. By default billboards to the camera (always legible). Pass
// `flat` with a `rotateY` to mount it statically on a wall (won't spin with the camera).
function FancyText({ children, position, rotateY = 0, size = 1, color = "#3b2f20", flat = false }: {
  children: string; position: [number, number, number]; rotateY?: number; size?: number; color?: string; flat?: boolean;
}) {
  const label = (
    <Text
      fontSize={size}
      color={color}
      letterSpacing={0.06}
      outlineWidth={size * 0.04}
      outlineColor="#1a120c"
      outlineBlur={size * 0.01}
      anchorX="center"
      anchorY="middle"
      material-toneMapped={false}
      material-depthWrite={false}
    >
      {children}
    </Text>
  );
  if (flat) return <group position={position} rotation-y={rotateY}>{label}</group>;
  return <Billboard position={position} follow>{label}</Billboard>;
}

type FacadeStyle = "stucco" | "brick" | "stone";

// Returns a colour map + an emissive map (lit windows glow at dusk) for a facade.
function facadeTextures(base: string, style: FacadeStyle = "stucco") {
  const lit: boolean[] = [];
  const map = makeTex((c) => {
    // base wall by style
    if (style === "brick") {
      c.fillStyle = "#9a5a44"; c.fillRect(0, 0, 256, 256);
      for (let by = 0; by < 32; by++) for (let bx = 0; bx < 10; bx++) {
        const off = (by % 2) * 13;
        c.fillStyle = `rgb(${150 + Math.random() * 25},${80 + Math.random() * 20},${60 + Math.random() * 15})`;
        c.fillRect(bx * 26 + off, by * 8, 24, 6);
      }
    } else if (style === "stone") {
      c.fillStyle = "#b7b0a2"; c.fillRect(0, 0, 256, 256);
      for (let by = 0; by < 10; by++) for (let bx = 0; bx < 6; bx++) {
        const g = 170 + Math.random() * 30;
        c.fillStyle = `rgb(${g},${g - 6},${g - 16})`;
        c.fillRect(bx * 43 + (by % 2) * 10, by * 26, 40, 23);
      }
    } else {
      c.fillStyle = base; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 24; i++) { c.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.04})`; c.fillRect(Math.random() * 256, 0, 1 + Math.random() * 2, 256); }
    }
    const grime = c.createLinearGradient(0, 150, 0, 256);
    grime.addColorStop(0, "rgba(40,40,50,0)"); grime.addColorStop(1, "rgba(40,40,50,0.16)");
    c.fillStyle = grime; c.fillRect(0, 150, 256, 106);
    for (const cy of [112, 236]) {
      c.fillStyle = "rgba(0,0,0,0.12)"; c.fillRect(0, cy, 256, 7);
      c.fillStyle = "rgba(255,255,255,0.75)"; c.fillRect(0, cy - 3, 256, 3);
    }
    let k = 0;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const px = 30 + x * 128, py = 24 + y * 128;
      const on = Math.random() > 0.4; lit[k++] = on;
      c.fillStyle = "#efe6d3"; c.fillRect(px - 10, py - 14, 80, 10);
      c.fillStyle = "#f3ead8"; c.fillRect(px - 6, py - 6, 72, 92);
      c.fillStyle = on ? "#ffd98a" : "#28303f"; c.fillRect(px, py, 60, 80);
      c.fillStyle = "#f3ead8"; c.fillRect(px + 28, py, 4, 80); c.fillRect(px, py + 38, 60, 4);
      c.fillStyle = "#e4dac4"; c.fillRect(px - 8, py + 86, 76, 8);
      c.fillStyle = "rgba(255,255,255,0.9)"; c.fillRect(px - 8, py + 84, 76, 4);
    }
  }, 1, 1);
  // emissive: only the lit windows glow
  const emissive = makeTex((c) => {
    c.fillStyle = "#000"; c.fillRect(0, 0, 256, 256);
    let k = 0;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const px = 30 + x * 128, py = 24 + y * 128;
      if (lit[k++]) { c.fillStyle = "#ffcf7a"; c.fillRect(px, py, 60, 80); }
    }
  }, 1, 1);
  return { map, emissive };
}

function Building({ x, z, w, d, h, color, style = "stucco", rot = 0 }: { x: number; z: number; w: number; d: number; h: number; color: string; style?: FacadeStyle; rot?: number }) {
  const { map, emissive } = useMemo(() => {
    const t = facadeTextures(color, style);
    const rx = Math.max(1, w / 8), ry = Math.max(1, h / 8);
    t.map.repeat.set(rx, ry); t.emissive.repeat.set(rx, ry);
    return t;
  }, [color, w, h, style]);
  const roofRot = w > d ? 0 : Math.PI / 2;
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial map={map} emissiveMap={emissive} emissive="#ffcf7a" emissiveIntensity={1.1} roughness={0.85} />
      </mesh>
      {/* ground-floor plinth */}
      <mesh position={[0, 1.2, 0]}><boxGeometry args={[w + 0.3, 2.4, d + 0.3]} /><meshStandardMaterial color="#b9ad95" roughness={0.9} /></mesh>
      {/* crown cornice */}
      <mesh position={[0, h - 0.4, 0]}><boxGeometry args={[w + 0.5, 0.8, d + 0.5]} /><meshStandardMaterial color="#efe6d3" roughness={0.8} /></mesh>
      {/* mid string course */}
      <mesh position={[0, h * 0.55, 0]}><boxGeometry args={[w + 0.25, 0.3, d + 0.25]} /><meshStandardMaterial color="#efe6d3" roughness={0.8} /></mesh>
      {/* pilaster strips on the two long faces */}
      {[-w / 2 + 1, 0, w / 2 - 1].map((px) => (
        <mesh key={px} position={[px, h / 2, d / 2 + 0.05]}><boxGeometry args={[0.6, h - 2, 0.3]} /><meshStandardMaterial color="#e3d8bf" roughness={0.85} /></mesh>
      ))}
      {/* little rooftop pediment */}
      <mesh position={[0, h + 0.4, d / 2 - 0.3]}><boxGeometry args={[w * 0.4, 1.4, 0.4]} /><meshStandardMaterial color="#efe6d3" /></mesh>
      {/* snow slab sitting on top of the facade box */}
      <mesh position={[0, h + 0.12, 0]} receiveShadow>
        <boxGeometry args={[w + 0.3, 0.3, d + 0.3]} />
        <meshStandardMaterial color="#eef3fb" roughness={1} />
      </mesh>
      {/* snow-dusted terracotta ridge roof */}
      <mesh position={[0, h + 1.6, 0]} rotation={[0, roofRot, 0]}>
        <cylinderGeometry args={[0.01, Math.max(w, d) / 2, 3, 4, 1]} />
        <meshStandardMaterial color="#9c4733" roughness={0.9} flatShading />
      </mesh>
      {/* thin snow cap over the roof ridge */}
      <mesh position={[0, h + 1.9, 0]} rotation={[0, roofRot, 0]}>
        <cylinderGeometry args={[0.01, Math.max(w, d) / 2.3, 2.4, 4, 1]} />
        <meshStandardMaterial color="#eef3fb" roughness={1} flatShading transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

// ---- Special, named buildings: grander facade with balconies, a banner,
// rooftop statues and an arched doorway + name sign. Edit SPECIAL_BUILDINGS to name/place. ----
export type SpecialKind = "classic" | "baroque" | "tower" | "artnouveau" | "church";
export type Special = {
  name: string; x: number; z: number; w?: number; d?: number; h?: number;
  color?: string; style?: FacadeStyle; ry?: number; banner?: string; kind?: SpecialKind;
};
// Named/special buildings come from map.json (editable in the in-game Map Editor).
export const SPECIAL_BUILDINGS: Special[] = ((mapData as { specials?: Special[] }).specials ?? []).map((s) => ({
  ...s,
  style: (s.style as FacadeStyle) ?? "stone",
}));

// Ornamental roof crown that varies by building kind.
function SpecialRoof({ kind = "classic", w, d, h }: { kind?: SpecialKind; w: number; d: number; h: number }) {
  if (kind === "baroque") return (
    <group position={[0, h, 0]}>
      <mesh position={[0, 1.2, 0]}><cylinderGeometry args={[w * 0.28, w * 0.32, 2, 16]} /><meshStandardMaterial color="#c6b893" /></mesh>
      <mesh position={[0, 3, 0]}><sphereGeometry args={[w * 0.3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#5a8475" metalness={0.4} roughness={0.5} /></mesh>
      <mesh position={[0, 3.05, 0]}><sphereGeometry args={[w * 0.31, 18, 10, 0, Math.PI * 2, 0, Math.PI / 6]} /><meshStandardMaterial color="#eef3fb" roughness={1} transparent opacity={0.9} /></mesh>
      <mesh position={[0, 5, 0]}><coneGeometry args={[0.3, 1.2, 8]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} /></mesh>
    </group>
  );
  if (kind === "tower") return (
    <group position={[0, h, 0]}>
      <mesh position={[0, 0.4, 0]}><boxGeometry args={[w + 0.6, 0.8, d + 0.6]} /><meshStandardMaterial color="#efe6d3" /></mesh>
      <mesh position={[0, 3.5, 0]}><coneGeometry args={[w * 0.5, 6, 4]} /><meshStandardMaterial color="#8a3b2e" roughness={0.9} flatShading /></mesh>
      <mesh position={[0, 6.6, 0]}><sphereGeometry args={[0.35, 10, 10]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} /></mesh>
    </group>
  );
  if (kind === "church") return (
    <group position={[0, h, 0]}>
      {[-w / 3, w / 3].map((tx) => (
        <group key={tx} position={[tx, 0, 0]}>
          <mesh position={[0, 2, 0]}><boxGeometry args={[w * 0.3, 4, d * 0.3]} /><meshStandardMaterial color="#cdbb97" /></mesh>
          <mesh position={[0, 5.5, 0]}><coneGeometry args={[w * 0.22, 3.5, 6]} /><meshStandardMaterial color="#5a6b63" metalness={0.3} flatShading /></mesh>
          <mesh position={[0, 7.4, 0]}><boxGeometry args={[0.1, 1, 0.1]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} /></mesh>
          <mesh position={[0, 7.1, 0]}><boxGeometry args={[0.5, 0.1, 0.1]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} /></mesh>
        </group>
      ))}
    </group>
  );
  if (kind === "artnouveau") return (
    <group position={[0, h, 0]}>
      {/* curved ornamental gable */}
      <mesh position={[0, 1.4, d / 2 - 0.3]}><cylinderGeometry args={[w * 0.4, w * 0.4, 0.6, 20, 1, false, 0, Math.PI]} rotation-z={0} /><meshStandardMaterial color="#e6dcc2" /></mesh>
      <mesh position={[0, 0.4, 0]}><boxGeometry args={[w + 0.5, 0.8, d + 0.5]} /><meshStandardMaterial color="#c9a05a" metalness={0.3} /></mesh>
      <mesh position={[0, 2.4, d / 2 - 0.3]}><sphereGeometry args={[0.5, 12, 12]} /><meshStandardMaterial color="#b89a4a" metalness={0.7} /></mesh>
    </group>
  );
  // classic: mansard with snow
  return (
    <group position={[0, h, 0]}>
      <mesh position={[0, 1, 0]}><boxGeometry args={[w + 0.4, 2, d + 0.4]} /><meshStandardMaterial color="#8a3b2e" roughness={0.9} flatShading /></mesh>
      <mesh position={[0, 2.1, 0]}><boxGeometry args={[w, 0.3, d]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
    </group>
  );
}

function SpecialBuilding({ name, x, z, w = 12, d = 11, h = 24, color = "#e8ddc8", style = "stone", ry = 0, banner, kind = "classic" }: Special) {
  const front = d / 2 + 0.2;
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      <Building x={0} z={0} w={w} d={d} h={h} color={color} style={style} />
      <SpecialRoof kind={kind} w={w} d={d} h={h} />
      {/* balconies — hotels / art-nouveau / classic */}
      {(kind === "classic" || kind === "artnouveau" || kind === "baroque") && [h * 0.5, h * 0.72].map((by) => (
        <group key={by} position={[0, by, front]}>
          <mesh position={[0, 0, 0.25]}><boxGeometry args={[w * 0.6, 0.2, 0.9]} /><meshStandardMaterial color="#d7cdb8" roughness={0.9} /></mesh>
          {Array.from({ length: 7 }).map((_, k) => (
            <mesh key={k} position={[(-0.3 + k / 7) * w * 0.6, 0.4, 0.6]}><boxGeometry args={[0.06, 0.8, 0.06]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} /></mesh>
          ))}
          <mesh position={[0, 0.85, 0.6]}><boxGeometry args={[w * 0.6, 0.08, 0.1]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} /></mesh>
        </group>
      ))}
      {/* rooftop statues — baroque / classic grandeur */}
      {(kind === "baroque" || kind === "classic") && [-w / 2 + 1, 0, w / 2 - 1].map((sx) => (
        <group key={sx} position={[sx, h + 0.3, front - 0.4]}>
          <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.5, 1.2, 0.5]} /><meshStandardMaterial color="#cfc5ad" roughness={0.9} /></mesh>
          <mesh position={[0, 1.4, 0]}><sphereGeometry args={[0.3, 10, 8]} /><meshStandardMaterial color="#cfc5ad" roughness={0.9} /></mesh>
        </group>
      ))}
      {/* giant engaged columns — tower / church monumentality */}
      {(kind === "tower" || kind === "church") && [-w / 3, w / 3].map((cx) => (
        <mesh key={cx} position={[cx, h / 2, front - 0.1]}><cylinderGeometry args={[0.5, 0.55, h - 1, 12]} /><meshStandardMaterial color="#e3d8bf" roughness={0.85} /></mesh>
      ))}
      {/* round rose window — church / art-nouveau */}
      {(kind === "church" || kind === "artnouveau") && (
        <mesh position={[0, h * 0.62, front]}><cylinderGeometry args={[1.1, 1.1, 0.2, 16]} rotation-x={Math.PI / 2} /><meshStandardMaterial color="#8fb4d6" emissive="#4a6b8a" emissiveIntensity={0.3} metalness={0.3} roughness={0.1} /></mesh>
      )}
      {banner && (
        <group position={[w / 2 + 0.3, h * 0.45, front + 1.4]}>
          {/* hanging sign on a bracket, projecting out past the balconies/columns */}
          <mesh position={[-0.9, 0.9, 0]}><boxGeometry args={[1.8, 0.1, 0.1]} /><meshStandardMaterial color={MS.brass} metalness={0.7} /></mesh>
          <mesh position={[-1.7, 0.3, 0]}><boxGeometry args={[0.1, 1.2, 0.1]} /><meshStandardMaterial color={MS.brass} metalness={0.7} /></mesh>
          <mesh><boxGeometry args={[2.2, 1.2, 0.12]} /><meshStandardMaterial color="#8a1f2b" roughness={0.8} /></mesh>
          <FancyText position={[0, 0, 0.9]} size={0.5} color="#f3e7c0">{banner}</FancyText>
        </group>
      )}
      <group position={[0, 0, front - 0.1]}><GrandArch y={0} h={6.5} w={4.5} color="#efe7d2" /></group>
      <Stairs width={7} steps={3} z={front + 1.5} />
      <group position={[0, 9.6, front + 1]}>
        <mesh><boxGeometry args={[Math.min(w + 1, name.length * 0.62 + 1.5), 1.3, 0.2]} /><meshStandardMaterial color={MS.green} roughness={0.7} /></mesh>
        <FancyText position={[0, 0, 0.14]} size={0.52} color="#f3e7c0" flat>{name}</FancyText>
      </group>
    </group>
  );
}

// A period cast-iron streetlamp with a warm glowing globe.
function StreetLamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 2.2, 0]}><cylinderGeometry args={[0.1, 0.16, 4.4, 10]} /><meshStandardMaterial color="#2b2f36" metalness={0.5} roughness={0.5} /></mesh>
      <mesh position={[0, 4.5, 0]}><sphereGeometry args={[0.32, 12, 12]} /><meshStandardMaterial color="#fff1c8" emissive="#ffdf9a" emissiveIntensity={1.4} /></mesh>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.35, 0.45, 0.4, 10]} /><meshStandardMaterial color="#2b2f36" metalness={0.4} /></mesh>
    </group>
  );
}

// A ground-floor shopfront: awning, lit window, and a sign (BAR / ATM / BANKA / shop).
function Shopfront({ x, z, ry = 0, label, color = "#b4302a" }: { x: number; z: number; ry?: number; label: string; color?: string }) {
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      {/* lit display window (narrower, to make room for a door) */}
      <mesh position={[-0.7, 1.6, 0.05]}><boxGeometry args={[1.9, 2.6, 0.1]} /><meshStandardMaterial color="#ffe9b0" emissive="#ffdca0" emissiveIntensity={0.8} /></mesh>
      <mesh position={[0, 1.6, 0.12]}><boxGeometry args={[3.6, 2.8, 0.08]} /><meshStandardMaterial color="#3a2f24" /></mesh>
      {/* glass door on the right */}
      <mesh position={[1.1, 1.3, 0.16]}><boxGeometry args={[1.0, 2.2, 0.06]} /><meshStandardMaterial color="#bfe0ea" emissive="#dff1f7" emissiveIntensity={0.3} metalness={0.3} roughness={0.1} /></mesh>
      <mesh position={[1.1, 1.3, 0.2]}><boxGeometry args={[1.1, 2.3, 0.04]} /><meshStandardMaterial color="#5a4a36" /></mesh>
      <mesh position={[0.78, 1.3, 0.24]}><boxGeometry args={[0.06, 0.4, 0.06]} /><meshStandardMaterial color={MS.brass} metalness={0.7} /></mesh>
      {/* awning */}
      <mesh position={[0, 3.2, 0.6]} rotation-x={-0.5}><boxGeometry args={[3.8, 0.1, 1.1]} /><meshStandardMaterial color={color} roughness={0.7} /></mesh>
      {/* two warm wall lanterns flanking the front */}
      {[-1.7, 1.7].map((lx) => (
        <group key={lx} position={[lx, 2.6, 0.3]}>
          <mesh><boxGeometry args={[0.22, 0.4, 0.22]} /><meshStandardMaterial color="#2b2320" /></mesh>
          <mesh><boxGeometry args={[0.15, 0.3, 0.15]} /><meshStandardMaterial color="#ffe9b8" emissive="#ffdf9a" emissiveIntensity={1.3} /></mesh>
        </group>
      ))}
      {/* sign board */}
      <mesh position={[0, 3.9, 0.2]}><boxGeometry args={[3, 0.8, 0.1]} /><meshStandardMaterial color={color} roughness={0.6} /></mesh>
      <FancyText position={[0, 3.9, 0.28]} size={0.42} color="#fff3d6" flat>{label}</FancyText>
    </group>
  );
}

// Twin tram rails as two steel strips along a run (axis "x" or "z").
// Twin steel rails laid along a tram line's polyline (one quad per segment).
function TramRails({ line }: { line: TramLine }) {
  return (
    <group>
      {line.pts.slice(1).map((b, i) => {
        const a = line.pts[i]!;
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const ang = Math.atan2(b.x - a.x, b.z - a.z);
        return (
          <group key={i} position={[mx, 0.045, mz]} rotation-y={ang}>
            {[-0.7, 0.7].map((o) => (
              <mesh key={o} position={[o, 0, 0]} receiveShadow><boxGeometry args={[0.12, 0.04, len]} /><meshStandardMaterial color="#8a8f98" metalness={0.8} roughness={0.3} /></mesh>
            ))}
          </group>
        );
      })}
      {/* rounded rail joints at each waypoint (smooth turns) */}
      {line.pts.map((p, i) => (
        <mesh key={`j${i}`} position={[p.x, 0.05, p.z]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.58, 0.82, 16]} /><meshStandardMaterial color="#8a8f98" metalness={0.8} roughness={0.3} /></mesh>
      ))}
    </group>
  );
}

// A Prague tram following its line (turns included), driven by game.clock so the
// visual matches the collision check. Line number shown on the front.
// One tram car body: windows both sides + doors.
function TramCar({ color, lead }: { color: string; lead?: boolean }) {
  return (
    <group>
      <mesh position={[0, 1.7, 0]} castShadow><boxGeometry args={[2.2, 2.6, 7]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
      <mesh position={[0, 2.5, 0]}><boxGeometry args={[2.3, 0.5, 7.1]} /><meshStandardMaterial color="#efe9df" /></mesh>
      {/* windows on BOTH sides */}
      {[1.12, -1.12].map((sx) => [-2.4, -0.8, 0.8, 2.4].map((wz) => (
        <mesh key={`${sx}:${wz}`} position={[sx, 1.95, wz]}><boxGeometry args={[0.05, 1.0, 1.1]} /><meshStandardMaterial color="#bfe0ea" emissive="#dff1f7" emissiveIntensity={0.35} metalness={0.3} roughness={0.1} /></mesh>
      )))}
      {/* passenger doors on both sides (darker panels, mid-height) */}
      {[1.13, -1.13].map((sx) => [-1.6, 1.6].map((wz) => (
        <mesh key={`d${sx}:${wz}`} position={[sx, 1.3, wz]}><boxGeometry args={[0.06, 2.0, 0.9]} /><meshStandardMaterial color="#2b3236" metalness={0.3} roughness={0.4} /></mesh>
      )))}
      <mesh position={[0, 0.5, 0]}><boxGeometry args={[1.6, 0.4, 6.6]} /><meshStandardMaterial color="#2b2320" /></mesh>
      {[-2.3, 2.3].map((wz) => <mesh key={wz} position={[0, 0.3, wz]}><cylinderGeometry args={[0.4, 0.4, 1.8, 12]} /><meshStandardMaterial color="#1c1c1c" /></mesh>)}
      <mesh position={[0, 3, 0]}><boxGeometry args={[0.1, 0.8, 0.1]} /><meshStandardMaterial color="#555" metalness={0.6} /></mesh>
      {lead && (
        <group>
          <mesh position={[0, 2, 3.56]}><boxGeometry args={[1.2, 0.8, 0.08]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
        </group>
      )}
    </group>
  );
}

function Tram({ game, line }: { game: GameState; line: TramLine }) {
  const g = useRef<THREE.Group>(null);
  const g2 = useRef<THREE.Group>(null);
  const twoCars = line.num === 22; // tram 22 runs a second wagon
  useFrame(() => {
    const p = tramPosOn(line, game.clock);
    if (g.current) { g.current.position.set(p.x, 0, p.z); g.current.rotation.y = p.heading; }
    if (g2.current && twoCars) {
      const p2 = tramPosOn(line, game.clock - 1.8); // trails well behind — clear gap between wagons
      g2.current.position.set(p2.x, 0, p2.z); g2.current.rotation.y = p2.heading;
    }
  });
  const p0 = line.pts[0]!;
  return (
    <>
      <group ref={g} position={[p0.x, 0, p0.z]}>
        <TramCar color={line.color} lead />
        <FancyText position={[0, 2, 3.62]} size={0.6} color="#ffd23f">{String(line.num)}</FancyText>
      </group>
      {twoCars && <group ref={g2} position={[p0.x, 0, p0.z]}><TramCar color={line.color} /></group>}
    </>
  );
}

const RIVER_Y = -8; // the river sits ~2+ floors below the streets
// Prague Castle + Charles Bridge replica on the far bank — visible backdrop, not accessible.
// Fixed far-bank cityscape across the river (stays put; simulates the other side).
function FarBank() {
  const win = "#ffdf9a";
  const blocks = FARBANK;
  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, b.h / 2, 0]} castShadow><boxGeometry args={[b.w, b.h, 9]} /><meshStandardMaterial color="#b7ad92" roughness={0.85} emissive="#2a2418" emissiveIntensity={0.2} /></mesh>
          <mesh position={[0, b.h + 0.4, 0]}><boxGeometry args={[b.w + 0.4, 1, 9.4]} /><meshStandardMaterial color="#8a3b2e" roughness={0.9} /></mesh>
          {/* lit windows on the +z face */}
          {[-2, 2].map((wx) => [0.3, 0.6].map((f) => (
            <mesh key={`z${wx}:${f}`} position={[wx, b.h * f, 4.6]}><boxGeometry args={[1, 1.3, 0.1]} /><meshStandardMaterial color={win} emissive={win} emissiveIntensity={0.8} /></mesh>
          )))}
          {/* RIVER-FACING -x facade: full window grid + sills + a central balcony, so the side the
              player sees across the water reads as a lively lit frontage (not a blank wall) */}
          <group position={[-b.w / 2 - 0.06, 0, 0]} rotation-y={-Math.PI / 2}>
            {[-2.6, 0, 2.6].map((wx) =>
              Array.from({ length: Math.max(1, Math.round(b.h / 3.2)) }).map((_, r) => {
                const wy = 2.4 + r * 3.1;
                if (wy > b.h - 1.2) return null;
                const lit = (r + (wx > 0 ? 1 : 0)) % 3 !== 0; // most lit, a few dark
                return (
                  <group key={`x${wx}:${r}`} position={[wx, wy, 0]}>
                    <mesh><boxGeometry args={[1, 1.5, 0.1]} /><meshStandardMaterial color={lit ? win : "#2b2a26"} emissive={lit ? win : "#000"} emissiveIntensity={lit ? 0.85 : 0} /></mesh>
                    {/* stone sill + frame */}
                    <mesh position={[0, -0.9, 0.02]}><boxGeometry args={[1.4, 0.18, 0.18]} /><meshStandardMaterial color="#a89d82" roughness={0.9} /></mesh>
                    <mesh position={[0, 0, -0.03]}><boxGeometry args={[1.3, 1.8, 0.06]} /><meshStandardMaterial color="#6f6552" roughness={0.95} /></mesh>
                  </group>
                );
              })
            )}
            {/* small wrought-iron balcony on the river front, first floor */}
            <mesh position={[0, 3.3, 0.35]}><boxGeometry args={[3.2, 0.12, 0.7]} /><meshStandardMaterial color="#2b2f36" roughness={0.6} metalness={0.4} /></mesh>
            {[-1.4, -0.7, 0, 0.7, 1.4].map((bx) => (
              <mesh key={bx} position={[bx, 3.7, 0.6]}><boxGeometry args={[0.06, 0.8, 0.06]} /><meshStandardMaterial color="#2b2f36" metalness={0.4} /></mesh>
            ))}
            {/* ground-floor door toward the embankment */}
            <mesh position={[0, 1.1, 0.06]}><boxGeometry args={[1.3, 2.2, 0.12]} /><meshStandardMaterial color="#4a2f1e" roughness={0.9} /></mesh>
          </group>
          {/* some are churches with a spire */}
          {b.church && (<group position={[0, b.h, 0]}>
            <mesh position={[0, 3, 0]}><boxGeometry args={[3, 6, 3]} /><meshStandardMaterial color="#9a8f74" /></mesh>
            <mesh position={[0, 8, 0]}><coneGeometry args={[2.1, 6, 6]} /><meshStandardMaterial color="#4a5a4a" flatShading /></mesh>
            <mesh position={[0, 11.3, 0]}><sphereGeometry args={[0.3, 8, 8]} /><meshStandardMaterial color="#d8b24a" emissive="#d8b24a" emissiveIntensity={0.5} metalness={0.6} /></mesh>
          </group>)}
        </group>
      ))}
    </group>
  );
}

// Prague Castle — palace wings + St Vitus cathedral with gothic windows & lights. Independently placed.
function Castle({ x, z }: { x: number; z: number }) {
  const win = "#ffdf9a";
  return (
    <group position={[x, 0, z]}>
      {/* hill */}
      <mesh position={[0, 2, 0]}><boxGeometry args={[70, 4, 30]} /><meshStandardMaterial color="#3a4636" roughness={1} /></mesh>
      {/* palace wings with pointed gothic windows + crenellations */}
      {[-18, -6, 6, 20].map((bx, i) => (
        <group key={bx} position={[bx, 4, 0]}>
          <mesh position={[0, 5, 0]} castShadow><boxGeometry args={[10, 10, 12]} /><meshStandardMaterial color="#c9bfa6" roughness={0.8} emissive="#2a2418" emissiveIntensity={0.2} /></mesh>
          <mesh position={[0, 10.4, 0]}><boxGeometry args={[10.4, 0.6, 12.4]} /><meshStandardMaterial color="#8a3b2e" roughness={0.9} /></mesh>
          {/* crenellations */}
          {[-4, -1.3, 1.3, 4].map((cx) => <mesh key={cx} position={[cx, 10.9, 6]}><boxGeometry args={[1, 0.8, 0.6]} /><meshStandardMaterial color="#b7ad92" /></mesh>)}
          {/* tall pointed gothic windows (lit) */}
          {[-3, 0, 3].map((wx) => [3.2, 6.8].map((wy) => (
            <group key={`${wx}:${wy}`} position={[wx, wy, 6.1]}>
              <mesh><boxGeometry args={[0.9, 1.7, 0.1]} /><meshStandardMaterial color={win} emissive={win} emissiveIntensity={0.9} /></mesh>
              <mesh position={[0, 1.1, 0]} rotation-z={Math.PI / 4}><boxGeometry args={[0.64, 0.64, 0.1]} /><meshStandardMaterial color={win} emissive={win} emissiveIntensity={0.9} /></mesh>
            </group>
          )))}
        </group>
      ))}
      {/* corner round towers with conical roofs */}
      {[-33, 33].map((tx) => (<group key={tx} position={[tx, 4, 6]}>
        <mesh position={[0, 7, 0]}><cylinderGeometry args={[2.4, 2.6, 14, 12]} /><meshStandardMaterial color="#c3b99e" roughness={0.85} /></mesh>
        <mesh position={[0, 16, 0]}><coneGeometry args={[3, 5, 12]} /><meshStandardMaterial color="#6a4030" flatShading /></mesh>
        <mesh position={[0, 8, 2.4]}><boxGeometry args={[0.7, 1.4, 0.1]} /><meshStandardMaterial color={win} emissive={win} emissiveIntensity={0.9} /></mesh>
      </group>))}
      {/* St Vitus Cathedral — twin gothic spires, rose window, flying buttresses */}
      <group position={[0, 4, -2]}>
        <mesh position={[0, 11, 0]} castShadow><boxGeometry args={[9, 22, 9]} /><meshStandardMaterial color="#b7ad92" roughness={0.85} /></mesh>
        {[-3, 3].map((sx) => (<group key={sx} position={[sx, 22, 2]}>
          <mesh position={[0, 3, 0]}><boxGeometry args={[2.4, 6, 2.4]} /><meshStandardMaterial color="#9a8f74" /></mesh>
          <mesh position={[0, 8, 0]}><coneGeometry args={[1.7, 7, 6]} /><meshStandardMaterial color="#4a5a4a" metalness={0.3} flatShading /></mesh>
          <mesh position={[0, 12, 0]}><sphereGeometry args={[0.3, 8, 8]} /><meshStandardMaterial color="#d8b24a" metalness={0.7} emissive="#d8b24a" emissiveIntensity={0.6} /></mesh>
        </group>))}
        {/* lit lancet windows up the nave */}
        {[-2.6, 0, 2.6].map((wx) => [5, 9, 13].map((wy) => (
          <mesh key={`${wx}:${wy}`} position={[wx, wy, 4.6]}><boxGeometry args={[1, 2.4, 0.1]} /><meshStandardMaterial color={win} emissive={win} emissiveIntensity={0.7} /></mesh>
        )))}
        {/* rose window */}
        <mesh position={[0, 17, 4.6]}><cylinderGeometry args={[1.7, 1.7, 0.2, 16]} rotation-x={Math.PI / 2} /><meshStandardMaterial color="#ffd6a0" emissive="#ffcf8a" emissiveIntensity={0.9} /></mesh>
      </group>
      {/* warm wash */}
      <pointLight position={[0, 28, 12]} intensity={1} color="#ffcf8a" distance={140} decay={1.2} />
    </group>
  );
}

// Charles Bridge — arched stone deck, gothic end towers, statue row, lanterns. Independently placed.
function CharlesBridge({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, RIVER_Y + 3.4, 0]} castShadow><boxGeometry args={[46, 1.4, 6]} /><meshStandardMaterial color="#9a8f7c" roughness={0.95} /></mesh>
      {/* arched piers dipping to the water */}
      {[-18, -6, 6, 18].map((px) => (<group key={px} position={[px, 0, 0]}>
        <mesh position={[0, RIVER_Y + 1.5, 0]}><boxGeometry args={[3, 4, 7]} /><meshStandardMaterial color="#8a8071" roughness={0.95} /></mesh>
        <mesh position={[6, RIVER_Y + 3, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[2.6, 0.8, 6, 12, Math.PI]} /><meshStandardMaterial color="#8a8071" roughness={0.95} /></mesh>
      </group>))}
      {/* baroque statues along the parapet */}
      {[-20, -12, -4, 4, 12, 20].map((px) => <mesh key={px} position={[px, RIVER_Y + 5, -2.6]}><boxGeometry args={[0.6, 1.8, 0.6]} /><meshStandardMaterial color="#6f685c" /></mesh>)}
      {/* lanterns with a warm glow along the deck */}
      {[-16, 0, 16].map((px) => (<group key={px} position={[px, RIVER_Y + 4.3, 2.6]}>
        <mesh><cylinderGeometry args={[0.06, 0.06, 1.6]} /><meshStandardMaterial color="#2b2f36" /></mesh>
        <mesh position={[0, 1, 0]}><sphereGeometry args={[0.24, 10, 10]} /><meshStandardMaterial color="#fff1c8" emissive="#ffdf9a" emissiveIntensity={1.4} /></mesh>
      </group>))}
      {/* gothic end towers with pointed windows + spire */}
      {[-23, 23].map((px) => (<group key={px} position={[px, RIVER_Y + 3.4, 0]}>
        <mesh position={[0, 7, 0]}><boxGeometry args={[4.5, 14, 6]} /><meshStandardMaterial color="#9a8070" roughness={0.9} /></mesh>
        <mesh position={[0, 15.5, 0]}><coneGeometry args={[3.4, 5, 4]} /><meshStandardMaterial color="#5a3b2e" flatShading /></mesh>
        {[5, 9].map((wy) => <mesh key={wy} position={[0, wy, 3.05]}><boxGeometry args={[1, 2, 0.1]} /><meshStandardMaterial color="#ffdf9a" emissive="#ffdf9a" emissiveIntensity={0.8} /></mesh>)}
      </group>))}
    </group>
  );
}

// Flowing river, set well below city level, with embankment walls.
// A car zipping left→right along a road, fast, looping. `phase` offsets it along the lane.
function Car({ from, to, z, speed = 22, phase = 0, color = "#9a2d2d" }: { from: number; to: number; z: number; speed?: number; phase?: number; color?: string }) {
  const g = useRef<THREE.Group>(null);
  const span = to - from;
  useFrame((s) => {
    if (!g.current) return;
    const p = ((s.clock.elapsedTime * speed) / Math.abs(span) + phase) % 1;
    g.current.position.x = from + span * p;
  });
  return (
    <group ref={g} position={[from, 0, z]} rotation-y={Math.PI / 2}>
      <mesh position={[0, 0.7, 0]} castShadow><boxGeometry args={[1.9, 1.1, 4]} /><meshStandardMaterial color={color} metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, 1.35, -0.3]}><boxGeometry args={[1.7, 0.8, 2]} /><meshStandardMaterial color={color} metalness={0.4} roughness={0.4} /></mesh>
      <mesh position={[0, 1.36, -0.3]}><boxGeometry args={[1.72, 0.6, 1.6]} /><meshStandardMaterial color="#bfe0ea" emissive="#dff1f7" emissiveIntensity={0.2} metalness={0.3} roughness={0.1} /></mesh>
      {/* headlights (front = +z local → travel dir after rotation) */}
      {[-0.6, 0.6].map((o) => <mesh key={o} position={[o, 0.6, 2]}><boxGeometry args={[0.3, 0.3, 0.1]} /><meshStandardMaterial color="#fff6d8" emissive="#ffe9a0" emissiveIntensity={1.6} /></mesh>)}
      {[[-1, 1.6], [1, 1.6], [-1, -1.6], [1, -1.6]].map(([wx, wz], i) => (
        <mesh key={i} position={[wx as number, 0.3, wz as number]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.35, 0.35, 0.3, 10]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
      ))}
    </group>
  );
}

function River({ x, z, w, d }: { x: number; z: number; w: number; d: number }) {
  const tex = useMemo(() => makeTex((c) => {
    c.fillStyle = "#2f6f9e"; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 150; i++) {
      c.strokeStyle = `rgba(190,225,245,${0.08 + Math.random() * 0.18})`;
      c.lineWidth = 1 + Math.random() * 2.5;
      const y = Math.random() * 256;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(64, y + 7, 192, y - 7, 256, y); c.stroke();
    }
  }, 4, 8), []);
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((s) => {
    tex.offset.y = (s.clock.elapsedTime * 0.05) % 1;
    tex.offset.x = Math.sin(s.clock.elapsedTime * 0.12) * 0.03;
    if (ref.current) ref.current.emissiveIntensity = 0.3 + Math.sin(s.clock.elapsedTime * 0.8) * 0.08;
  });
  return (
    <group>
      {/* riverbed well below the city */}
      <mesh rotation-x={-Math.PI / 2} position={[x, RIVER_Y, z]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial ref={ref} map={tex} color="#4f8fc0" emissive="#1c5a86" emissiveIntensity={0.3} metalness={0.5} roughness={0.15} transparent opacity={0.97} />
      </mesh>
      {/* Romanesque stone embankment walls down both long sides, dropping from street to water */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[x + (s * w) / 2, RIVER_Y / 2, z]} castShadow receiveShadow>
            <boxGeometry args={[2.4, -RIVER_Y + 1, d]} />
            <meshStandardMaterial color="#8d7f66" roughness={0.95} />
          </mesh>
          {/* rounded arch blind-arcade along the wall (Romanesque) */}
          {Array.from({ length: Math.max(2, Math.floor(d / 14)) }).map((_, k) => {
            const zz = z - d / 2 + 7 + k * 14;
            return (
              <group key={k} position={[x + (s * w) / 2 - s * 1.3, RIVER_Y + 2.2, zz]} rotation-y={s < 0 ? Math.PI / 2 : -Math.PI / 2}>
                <mesh rotation-x={Math.PI / 2}><torusGeometry args={[2.2, 0.4, 8, 14, Math.PI]} /><meshStandardMaterial color="#9a8c72" roughness={0.95} /></mesh>
                <mesh position={[0, -1.2, 0]}><boxGeometry args={[3.4, 2.4, 0.3]} /><meshStandardMaterial color="#5a5244" roughness={1} /></mesh>
              </group>
            );
          })}
          {/* capstone + snow at street level */}
          <mesh position={[x + (s * w) / 2, 0.4, z]}><boxGeometry args={[3, 0.6, d]} /><meshStandardMaterial color="#b7ab90" roughness={0.9} /></mesh>
          <mesh position={[x + (s * w) / 2, 0.75, z]}><boxGeometry args={[3.1, 0.12, d]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
        </group>
      ))}
    </group>
  );
}

// A big Christmas tree: tiered cone, red + gold baubles, spiral garland, glowing star.
function ChristmasTree({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  // place baubles/garland ON the tiered-cone surface so nothing floats
  const tiers = [{ y: 1.4, r: 3.4, h: 3.6 }, { y: 4, r: 2.4, h: 3 }, { y: 6.4, r: 1.4, h: 2.4 }] as const;
  const coneR = (y: number) => { // outer silhouette radius at height y
    let best = 0;
    for (const t of tiers) { const bot = t.y - t.h / 2, top = t.y + t.h / 2; if (y >= bot && y <= top) best = Math.max(best, t.r * (1 - (y - bot) / t.h)); }
    return best;
  };
  const baubles = useMemo(() => {
    const arr: { x: number; y: number; z: number; c: string }[] = [];
    for (let i = 0; i < 40; i++) {
      const y = 0.6 + (i / 40) * 7.2, a = i * 2.39, rad = Math.max(0.2, coneR(y) - 0.15);
      arr.push({ x: Math.cos(a) * rad, y, z: Math.sin(a) * rad, c: i % 2 ? "#c0392b" : "#e8c060" });
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.5, 0.6, 1]} /><meshStandardMaterial color="#4a3222" /></mesh>
      {tiers.map((t, i) => (
        <mesh key={i} position={[0, t.y, 0]} castShadow><coneGeometry args={[t.r, t.h, 14]} /><meshStandardMaterial color="#1f5133" flatShading /></mesh>
      ))}
      {/* snow dusting */}
      {[2.6, 4.8, 7].map((y, i) => <mesh key={y} position={[0, y, 0]}><coneGeometry args={[3.2 - i * 1, 0.5, 14]} /><meshStandardMaterial color="#eef3fb" flatShading transparent opacity={0.8} /></mesh>)}
      {/* baubles */}
      {baubles.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, b.z]}><sphereGeometry args={[0.22, 10, 10]} /><meshStandardMaterial color={b.c} emissive={b.c} emissiveIntensity={0.4} metalness={0.5} roughness={0.2} /></mesh>
      ))}
      {/* spiral garland of warm lights, on the surface */}
      {Array.from({ length: 45 }).map((_, i) => {
        const y = 0.6 + (i / 45) * 7.2, a = i * 1.1, rad = Math.max(0.15, coneR(y) - 0.05);
        return <mesh key={`g${i}`} position={[Math.cos(a) * rad, y, Math.sin(a) * rad]}><sphereGeometry args={[0.09, 6, 6]} /><meshStandardMaterial color="#ffe9a8" emissive="#ffdf8a" emissiveIntensity={1.4} /></mesh>;
      })}
      {/* golden star */}
      <mesh position={[0, 9.4, 0]}><octahedronGeometry args={[0.6]} /><meshStandardMaterial color="#ffe08a" emissive="#ffd24a" emissiveIntensity={1.6} metalness={0.7} roughness={0.2} /></mesh>
      <pointLight position={[0, 5, 0]} intensity={0.8} color="#ffcf7a" distance={30} decay={1.6} />
    </group>
  );
}

// A Christmas-market stall with a vendor who greets passers-by.
function MarketStall({ x, z, ry = 0, canopy = "#b4302a", say, heroPos, vendor = "#5a3d6a", goods = "pastry", sign }: {
  x: number; z: number; ry?: number; canopy?: string; say?: string | undefined; heroPos?: Vec | undefined; vendor?: string;
  goods?: string; sign?: string;
}) {
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      <mesh position={[0, 1, 0]} castShadow><boxGeometry args={[3.4, 1.4, 2]} /><meshStandardMaterial color="#7a5330" roughness={0.8} /></mesh>
      <mesh position={[0, 1.75, 0]}><boxGeometry args={[3.6, 0.1, 2.2]} /><meshStandardMaterial color="#5a3d22" /></mesh>
      {([[-1.6, -0.9], [1.6, -0.9], [-1.6, 0.9], [1.6, 0.9]] as const).map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.9, pz]}><cylinderGeometry args={[0.07, 0.07, 1.8]} /><meshStandardMaterial color="#6a4a2c" /></mesh>
      ))}
      {[-1.2, -0.4, 0.4, 1.2].map((px, i) => (
        <mesh key={px} position={[px, 3.05, 0]}><boxGeometry args={[0.8, 0.1, 2.6]} /><meshStandardMaterial color={i % 2 ? canopy : "#efe9df"} roughness={0.7} /></mesh>
      ))}
      <mesh position={[0, 3.15, -1.3]} rotation-x={0.5}><boxGeometry args={[3.6, 0.08, 0.6]} /><meshStandardMaterial color={canopy} /></mesh>
      {/* sign strip on the back (opposite the counter) */}
      {sign && (<><mesh position={[0, 2.2, -1.02]}><boxGeometry args={[3.2, 0.5, 0.06]} /><meshStandardMaterial color="#2b2320" /></mesh>
        <FancyText position={[0, 2.2, -1.08]} rotateY={Math.PI} size={0.28} color="#ffe9b8" flat>{sign}</FancyText></>)}
      {/* goods that match what the stall sells */}
      <group position={[0, 1.85, 0.2]}>
        {goods === "wine" && [-1, 0, 1].map((o) => (
          <group key={o} position={[o, 0, 0]}>
            <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.18, 0.2, 0.5, 12]} /><meshStandardMaterial color="#c43b2f" emissive="#7a1510" emissiveIntensity={0.3} /></mesh>
            <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.22, 0.22, 0.12, 12]} /><meshStandardMaterial color="#d8c060" metalness={0.5} /></mesh>
          </group>
        ))}
        {goods === "trdelnik" && [-1, 0, 1].map((o) => (
          <mesh key={o} position={[o, 0.3, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.2, 0.2, 0.5, 12]} /><meshStandardMaterial color="#9a6a3a" roughness={0.8} /></mesh>
        ))}
        {goods === "gingerbread" && [-1, 0, 1].map((o) => (
          <mesh key={o} position={[o, 0.25, 0]} rotation-x={-0.5}><boxGeometry args={[0.5, 0.6, 0.06]} /><meshStandardMaterial color="#8a4a22" roughness={0.8} /></mesh>
        ))}
        {goods === "ornaments" && [-1.1, -0.4, 0.3, 1.0].map((o, i) => (
          <mesh key={o} position={[o, 0.25, (i % 2) * 0.3]}><sphereGeometry args={[0.2, 12, 12]} /><meshStandardMaterial color={["#c0392b", "#e8c060", "#2a5f8f", "#1f6f4a"][i]!} emissive={["#c0392b", "#e8c060", "#2a5f8f", "#1f6f4a"][i]!} emissiveIntensity={0.35} metalness={0.5} roughness={0.2} /></mesh>
        ))}
        {goods === "chestnuts" && (<>
          <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.6, 0.55, 0.3, 16]} /><meshStandardMaterial color="#2b2320" metalness={0.4} /></mesh>
          {[-0.2, 0.1, 0.3, -0.05].map((o, i) => <mesh key={i} position={[o, 0.4, (i % 2) * 0.2 - 0.1]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#5a3620" /></mesh>)}
        </>)}
        {goods === "pastry" && [-1, 0, 1].map((o) => <mesh key={o} position={[o, 0.25, 0]}><boxGeometry args={[0.5, 0.3, 0.5]} /><meshStandardMaterial color={o === 0 ? "#c0392b" : "#d8a15a"} /></mesh>)}
        {goods === "klobasa" && (<>
          {/* grill with sausages + a bread basket */}
          <mesh position={[-0.5, 0.15, 0]}><boxGeometry args={[1.3, 0.2, 0.9]} /><meshStandardMaterial color="#2b2320" metalness={0.4} /></mesh>
          {[-0.8, -0.5, -0.2].map((o) => <mesh key={o} position={[o, 0.32, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.1, 0.1, 0.7, 10]} /><meshStandardMaterial color="#7a3b22" roughness={0.7} /></mesh>)}
          <mesh position={[0.9, 0.2, 0]}><boxGeometry args={[0.7, 0.3, 0.7]} /><meshStandardMaterial color="#9a6a3a" /></mesh>
          {[0.75, 1.0].map((o) => <mesh key={o} position={[o, 0.42, 0]}><capsuleGeometry args={[0.12, 0.3, 4, 8]} rotation-z={1} /><meshStandardMaterial color="#caa36a" /></mesh>)}
        </>)}
        {goods === "globes" && (<>
          {/* snow globes + hats/scarves rail */}
          {[-0.9, -0.3, 0.3].map((o, i) => <mesh key={o} position={[o, 0.3, 0]}><sphereGeometry args={[0.22, 14, 12]} /><meshStandardMaterial color="#bfe0ea" transparent opacity={0.5} metalness={0.3} roughness={0.1} emissive={["#c0392b", "#1f6f4a", "#2a5f8f"][i]!} emissiveIntensity={0.2} /></mesh>)}
          <mesh position={[1.0, 0.45, 0]}><boxGeometry args={[0.5, 0.5, 0.3]} /><meshStandardMaterial color="#c0392b" roughness={0.9} /></mesh>
          <mesh position={[1.0, 0.75, 0]}><sphereGeometry args={[0.12, 8, 8]} /><meshStandardMaterial color="#fff" /></mesh>
        </>)}
        {goods === "cocoa" && (<>
          {/* steaming pot + mugs */}
          <mesh position={[-0.6, 0.3, 0]}><cylinderGeometry args={[0.35, 0.3, 0.5, 14]} /><meshStandardMaterial color="#3a2f24" metalness={0.5} /></mesh>
          <mesh position={[-0.6, 0.62, 0]}><cylinderGeometry args={[0.37, 0.37, 0.06, 14]} /><meshStandardMaterial color="#5a3620" /></mesh>
          {[0.4, 0.8].map((o) => <mesh key={o} position={[o, 0.32, 0]}><cylinderGeometry args={[0.13, 0.11, 0.24, 12]} /><meshStandardMaterial color="#f4f0e6" /></mesh>)}
          {[0.4, 0.8].map((o) => <mesh key={`c${o}`} position={[o, 0.46, 0]}><cylinderGeometry args={[0.1, 0.1, 0.05, 10]} /><meshStandardMaterial color="#6b4a33" /></mesh>)}
        </>)}
      </group>
      {/* vendor behind the counter, facing the customers (+z); greets when you pass */}
      <NPC x={0} z={2.6} ry={Math.PI} shirt={vendor} pants="#39414d" hair="#3b2717" say={say} heroPos={heroPos} worldPos={{ x, z }} />
    </group>
  );
}

// A skater that glides in a loop on the rink (ellipse path), with leg swing.
function Skater({ cx, cz, rx, rz, speed, phase, shirt, hair = "#3b2717", kid = false }: {
  cx: number; cz: number; rx: number; rz: number; speed: number; phase: number; shirt: string; hair?: string; kid?: boolean;
}) {
  const g = useRef<THREE.Group>(null);
  const sp = useRef(0);
  useFrame((s) => {
    if (!g.current) return;
    const a = s.clock.elapsedTime * speed + phase;
    const x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
    g.current.position.set(x, 0, z);
    g.current.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) + Math.PI / 2;
    sp.current = 5;
  });
  return (
    <group ref={g} scale={kid ? 0.7 : 1}>
      <Person shirt={shirt} pants="#39414d" hair={hair} speedRef={sp} />
    </group>
  );
}

// An outdoor ice rink: glossy ice, low boards, skaters (kids + parents) + a penguin ticket-taker.
function IceRink({ x, z, heroPos }: { x: number; z: number; heroPos?: Vec | undefined }) {
  const W = 20, D = 14;
  return (
    <group position={[x, 0, z]}>
      {/* ice */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]} receiveShadow><planeGeometry args={[W, D]} /><meshStandardMaterial color="#cfe6f0" metalness={0.5} roughness={0.08} emissive="#9fc6da" emissiveIntensity={0.15} /></mesh>
      {/* boards around the edge */}
      {([[0, -D / 2, W, 0.3], [0, D / 2, W, 0.3], [-W / 2, 0, 0.3, D], [W / 2, 0, 0.3, D]] as const).map(([bx, bz, bw, bd], i) => (
        <mesh key={i} position={[bx, 0.5, bz]}><boxGeometry args={[bw, 1, bd]} /><meshStandardMaterial color="#e8e2d4" roughness={0.8} /></mesh>
      ))}
      {/* skaters: parents + kids looping */}
      <Skater cx={0} cz={0} rx={7} rz={4} speed={0.7} phase={0} shirt="#7a2d22" hair="#2a1c12" />
      <Skater cx={0} cz={0} rx={5} rz={2.5} speed={-0.9} phase={1.5} shirt="#245a3a" hair="#4a3020" kid />
      <Skater cx={0} cz={0} rx={8} rz={5} speed={0.6} phase={3} shirt="#3a4a7a" hair="#3b2717" />
      <Skater cx={0} cz={0} rx={3} rz={2} speed={1.1} phase={4.5} shirt="#b58aa0" hair="#5a4020" kid />
      <Skater cx={0} cz={0} rx={6.5} rz={3.5} speed={-0.65} phase={2.2} shirt="#8a5a2a" hair="#2a1c12" />
      {/* penguin ticket-taker at the entrance (front edge), with a bubble */}
      <group position={[-W / 2 - 1.5, 0, D / 2 + 1]}>
        <mesh position={[0, 0.7, 0]} castShadow><capsuleGeometry args={[0.5, 0.7, 6, 12]} /><meshStandardMaterial color="#1c232a" /></mesh>
        <mesh position={[0, 0.75, 0.32]}><capsuleGeometry args={[0.34, 0.5, 6, 12]} /><meshStandardMaterial color="#f4f0e6" /></mesh>
        <mesh position={[0, 1.45, 0]}><sphereGeometry args={[0.42, 14, 12]} /><meshStandardMaterial color="#1c232a" /></mesh>
        {[-0.14, 0.14].map((o) => <mesh key={o} position={[o, 1.5, 0.36]}><sphereGeometry args={[0.07, 8, 8]} /><meshStandardMaterial color="#fff" /></mesh>)}
        <mesh position={[0, 1.4, 0.42]} rotation-x={Math.PI / 2}><coneGeometry args={[0.1, 0.3, 8]} /><meshStandardMaterial color="#e8a33a" /></mesh>
        {/* little red scarf + santa hat */}
        <mesh position={[0, 1.1, 0.25]}><torusGeometry args={[0.36, 0.1, 8, 14]} /><meshStandardMaterial color="#c0392b" /></mesh>
        <mesh position={[0, 1.78, 0]}><coneGeometry args={[0.4, 0.6, 12]} /><meshStandardMaterial color="#c0392b" /></mesh>
        <mesh position={[0, 2.08, 0]}><sphereGeometry args={[0.12, 8, 8]} /><meshStandardMaterial color="#fff" /></mesh>
        <RinkBubble heroPos={heroPos} at={{ x: x - W / 2 - 1.5, z: z + D / 2 + 1 }} />
      </group>
      {/* entrance sign */}
      <FancyText position={[-W / 2 - 1.5, 2.9, D / 2 + 1]} size={0.4} color="#bfe0ea" flat>⛸ KLUZIŠTĚ ⛸</FancyText>
    </group>
  );
}

// Billboarded speech bubble for the penguin (world-space proximity).
function RinkBubble({ heroPos, at }: { heroPos?: Vec | undefined; at: Vec }) {
  const b = useRef<THREE.Group>(null);
  const say = "¿Patines para dos? ¡Los boletos, por favor! ...una aleta, en realidad. 🐧";
  useFrame(() => { if (b.current) b.current.visible = !!heroPos && (heroPos.x - at.x) ** 2 + (heroPos.z - at.z) ** 2 < 64; });
  return (
    <Billboard ref={b} position={[0, 2.5, 0]} visible={false} follow>
      <mesh><boxGeometry args={[5, 0.8, 0.05]} /><meshStandardMaterial color="#fbf7ee" /></mesh>
      <mesh position={[0, -0.48, 0]}><coneGeometry args={[0.12, 0.3, 4]} /><meshStandardMaterial color="#fbf7ee" /></mesh>
      <Text position={[0, 0, 0.04]} fontSize={0.2} maxWidth={4.8} textAlign="center" color="#2d2416" anchorX="center" anchorY="middle" material-depthWrite={false}>{say}</Text>
    </Billboard>
  );
}

function City({ game }: { game: GameState }) {
  const ground = useMemo(() => makeTex((c) => {
    c.fillStyle = "#5b616e"; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const g = 95 + Math.random() * 35;
      c.fillStyle = `rgb(${g - 6},${g - 2},${g + 6})`;
      c.fillRect(x * 16 + 1 + (y % 2) * 8, y * 16 + 1, 14, 14);
    }
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(238,243,251,${0.3 + Math.random() * 0.5})`;
      const r = 4 + Math.random() * 14;
      c.beginPath(); c.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2); c.fill();
    }
    // trodden/tyre tracks: two darker wet lanes down the middle
    for (const tx of [96, 160]) {
      const grad = c.createLinearGradient(tx - 14, 0, tx + 14, 0);
      grad.addColorStop(0, "rgba(40,46,54,0)"); grad.addColorStop(0.5, "rgba(40,46,54,0.35)"); grad.addColorStop(1, "rgba(40,46,54,0)");
      c.fillStyle = grad; c.fillRect(tx - 14, 0, 28, 256);
    }
  }, 60, 60), []);
  // Regular buildings come from map.json (BLOCKS) — editable in the Map Editor.
  const blocks = BLOCKS.map((b) => ({ ...b, style: (b.style as FacadeStyle) }));
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial map={ground} roughness={1} />
      </mesh>
      {ZONES.map((r, k) => (
        <mesh key={k} rotation-x={-Math.PI / 2} position={[(r.x0 + r.x1) / 2, 0.02 + k * 0.01, (r.z0 + r.z1) / 2]} receiveShadow>
          <planeGeometry args={[r.x1 - r.x0 - 4, r.z1 - r.z0 - 4]} />
          <meshStandardMaterial color="#dfe6f2" roughness={1} transparent opacity={0.55} polygonOffset polygonOffsetFactor={-1} depthWrite={false} />
        </mesh>
      ))}
      {/* --- road surfaces: soft-cornered, light + translucent so the snow shows through,
             laid BELOW the tram rails (rails sit on top) --- */}
      {ROADS.map((r, k) => {
        const col = r.kind === "pavement" ? "#d8d2c4" : "#5a626c";
        const y = r.kind === "pavement" ? 0.016 : 0.01; // below the rails (y≈0.04)
        const off = r.kind === "pavement" ? -3 : -2;
        const cr = Math.min(r.cr ?? 1.2, r.w / 2, r.d / 2); // soft-corner radius (editable per road)
        return (
          <group key={k}>
            <mesh rotation-x={-Math.PI / 2} position={[r.x, y, r.z]} receiveShadow>
              <planeGeometry args={[r.w, r.d]} />
              <meshStandardMaterial color={col} roughness={1} transparent opacity={0.6} polygonOffset polygonOffsetFactor={off} depthWrite={false} />
            </mesh>
            {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={[r.x + sx * (r.w / 2 - cr), y + 0.001, r.z + sz * (r.d / 2 - cr)]}>
                <circleGeometry args={[cr, 10]} />
                <meshStandardMaterial color={col} roughness={1} transparent opacity={0.6} polygonOffset polygonOffsetFactor={off - 1} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
      {Array.from({ length: 14 }).map((_, k) => <mesh key={k} rotation-x={-Math.PI / 2} position={[2, 0.12, -88 + k * 10]}><planeGeometry args={[0.4, 3]} /><meshStandardMaterial color="#e7e0cf" roughness={1} polygonOffset polygonOffsetFactor={-4} /></mesh>)}

      {/* Central tree-lined median running down street 1 (some trees moved to the theatre street) */}
      {[-78, -30, 42].map((z) => (
        <group key={z}>
          <mesh position={[4, 0.2, z]} receiveShadow><boxGeometry args={[3, 0.4, 14]} /><meshStandardMaterial color="#e7edf7" roughness={1} /></mesh>
          {[-4, 4].map((o) => <Tree key={o} x={4} z={z + o} />)}
        </group>
      ))}
      {/* trees relocated onto the theatre street (north edge, before the tram) */}
      {[24, 48, 96, 120].map((tx) => <Tree key={`tt${tx}`} x={tx} z={47} />)}
      {/* Roundabout midway down the final street */}
      <group position={[ROUNDABOUT.x, 0, ROUNDABOUT.z]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]}><ringGeometry args={[3.2, 5, 28]} /><meshStandardMaterial color="#cfd8e6" roughness={1} /></mesh>
        <mesh position={[0, 0.25, 0]}><cylinderGeometry args={[3.2, 3.4, 0.5, 24]} /><meshStandardMaterial color="#e7edf7" roughness={1} /></mesh>
        {[0, 1, 2].map((k) => <Tree key={k} x={Math.cos(k * 2.1) * 1.4} z={Math.sin(k * 2.1) * 1.4} />)}
      </group>
      {/* The Vltava — rivers from map.json (editable), with flowing water + its own embankment walls */}
      {RIVERS.map((r, i) => <River key={i} {...r} />)}
      {/* Prague Castle + Charles Bridge across the river (far bank, left of the island) — backdrop */}
      {/* Prague Castle + Charles Bridge (position editable); fixed far-bank city stays put */}
      <Castle x={CASTLE.x} z={CASTLE.z} />
      <CharlesBridge x={CHARLES_BRIDGE.x} z={CHARLES_BRIDGE.z} />
      <FarBank />
      {/* wooded island mid-river (position/size from map.json → ISLAND) */}
      <group position={[ISLAND.x, 0, ISLAND.z]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]}><circleGeometry args={[ISLAND.r, 24]} /><meshStandardMaterial color="#e7edf7" roughness={1} /></mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}><circleGeometry args={[ISLAND.r + 1, 24]} /><meshStandardMaterial color="#6f7d63" roughness={1} /></mesh>
        {([[-6, -4], [4, 2], [-2, 6], [8, -5]] as const).map(([tx, tz], i) => <Tree key={i} x={tx * (ISLAND.r / 16)} z={tz * (ISLAND.r / 16)} />)}
      </group>
      {/* old stone bridge straight ahead (blocked by works) */}
      <group position={[BRIDGE.x, 0, BRIDGE.z]}>
        <mesh position={[12, 1.4, 0]} castShadow><boxGeometry args={[40, 1.4, 9]} /><meshStandardMaterial color="#9a8f7c" roughness={0.95} /></mesh>
        {/* arches / piers */}
        {[-2, 10, 22].map((px) => (
          <mesh key={px} position={[px, 0.2, 0]}><boxGeometry args={[4, 2, 10]} /><meshStandardMaterial color="#8a8071" roughness={0.95} /></mesh>
        ))}
        {/* parapet statues */}
        {[2, 10, 18].map((px) => <mesh key={px} position={[px, 2.6, -4]}><boxGeometry args={[0.6, 1.6, 0.6]} /><meshStandardMaterial color="#7a7266" /></mesh>)}
        {/* snow on the deck */}
        <mesh position={[12, 2.15, 0]}><boxGeometry args={[40, 0.2, 9]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
        {/* CONSTRUCTION barrier at the near end — bridge is closed */}
        <group position={[-10, 0, 0]}>
          {[-3, 0, 3].map((bz) => (
            <mesh key={bz} position={[0, 1, bz]} rotation-z={0.0}><boxGeometry args={[0.2, 2, 2.6]} /><meshStandardMaterial color="#e4b33a" /></mesh>
          ))}
          {/* red/white striped top rail */}
          <mesh position={[0, 2.1, 0]}><boxGeometry args={[0.3, 0.4, 8]} /><meshStandardMaterial color="#c43b2f" /></mesh>
          {/* sign board + text both face the approaching player (−x), turned 90° */}
          <mesh position={[0, 3, 0]} rotation-y={Math.PI / 2}><boxGeometry args={[2.6, 1.6, 0.1]} /><meshStandardMaterial color="#e4b33a" /></mesh>
          <FancyText position={[-0.12, 3.2, 0]} rotateY={-Math.PI / 2} size={0.34} color="#2d2416" flat>UZAVŘENO</FancyText>
          <FancyText position={[-0.12, 2.6, 0]} rotateY={-Math.PI / 2} size={0.18} color="#2d2416" flat>construction ongoing</FancyText>
        </group>
      </group>
      {/* Snowstorm haze over each storm region (from map.json, editable) */}
      {STORMS.map((r, i) => (
        <mesh key={i} position={[(r.x0 + r.x1) / 2, 6, (r.z0 + r.z1) / 2]}>
          <boxGeometry args={[r.x1 - r.x0, 14, r.z1 - r.z0]} />
          <meshStandardMaterial color="#dfe6f2" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      ))}
      {blocks.map((b, k) => <Building key={k} {...b} />)}
      <Props />
      {SPECIAL_BUILDINGS.map((s) => <SpecialBuilding key={s.name} {...s} />)}
      {/* streetlamps lining both sidewalks (denser) */}
      {[-82, -66, -50, -34, -18, -2, 14, 30, 46].map((z) => <StreetLamp key={`lw${z}`} x={-13} z={z} />)}
      {[-82, -66, -50, -34, -18, -2, 14, 30, 46].map((z) => <StreetLamp key={`le${z}`} x={21} z={z} />)}
      {[0, 24, 48, 66, 90, 114].map((x) => <StreetLamp key={`fn${x}`} x={x} z={53} />)}
      {[0, 24, 48, 66, 90, 114].map((x) => <StreetLamp key={`fs${x}`} x={x} z={67} />)}
      {/* ground-floor shops (from map.json, editable & attachable to building facades) */}
      {SHOPS.map((s, i) => <Shopfront key={i} {...s} />)}
      {/* --- Christmas market stalls (from map.json, editable) --- */}
      <ChristmasTree x={4} z={-14} scale={1.3} />
      {STALLS.map((s, i) => (
        <MarketStall key={i} x={s.x} z={s.z} ry={s.ry} canopy={s.canopy}
          goods={s.goods} sign={s.sign} heroPos={game.pos} say={s.say} vendor={s.vendor} />
      ))}
      {/* outdoor pedestrians (from map.json, editable) */}
      {WALKERS.map((w, i) => <WalkingNPC key={i} a={[w.ax, w.az]} b={[w.bx, w.bz]} shirt={w.shirt} pants={w.pants} hair={w.hair} speed={w.speed} />)}
      {/* ice rink with skating kids + parents, penguin ticket-taker (north of the street, before the tram) */}
      {RINKS.map((r, i) => <IceRink key={i} x={r.x} z={r.z} heroPos={game.pos} />)}
      {/* tram lines (routes from map.json, editable in the Map Editor) */}
      {TRAM_LINES.map((line, i) => <TramRails key={`r${i}`} line={line} />)}
      {TRAM_LINES.map((line, i) => <Tram key={`t${i}`} game={game} line={line} />)}
      <Museum />
      {/* busy road right in front of the museum — fast cars L→R; Marco can't cross (barrier below) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, -99]} receiveShadow><planeGeometry args={[90, 7]} /><meshStandardMaterial color="#3a4048" roughness={1} polygonOffset polygonOffsetFactor={-2} /></mesh>
      {[0, 0.33, 0.66].map((ph, i) => <Car key={i} from={-44} to={44} z={-97.6} speed={26} phase={ph} color={["#9a2d2d", "#2d4a7a", "#d8c060"][i]!} />)}
      {[0.15, 0.5, 0.82].map((ph, i) => <Car key={`b${i}`} from={-44} to={44} z={-100.4} speed={24} phase={ph} color={["#3a6a4a", "#7a4a2a", "#5a5a66"][i]!} />)}
      <MandS />
      <Theatre />
      <StVaclav />
      <Snow />
    </>
  );
}

// A park bench (snow-dusted).
function Bench({ x, z, ry = 0 }: { x: number; z: number; ry?: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[1.6, 0.15, 0.5]} /><meshStandardMaterial color="#6b4a33" roughness={0.8} /></mesh>
      <mesh position={[0, 0.56, 0]}><boxGeometry args={[1.6, 0.05, 0.5]} /><meshStandardMaterial color="#eef3fb" roughness={1} transparent opacity={0.8} /></mesh>
      <mesh position={[0, 0.85, -0.2]}><boxGeometry args={[1.6, 0.5, 0.08]} /><meshStandardMaterial color="#6b4a33" roughness={0.8} /></mesh>
      {[-0.7, 0.7].map((o) => <mesh key={o} position={[o, 0.25, 0]}><boxGeometry args={[0.1, 0.5, 0.45]} /><meshStandardMaterial color="#2b2f36" metalness={0.4} /></mesh>)}
    </group>
  );
}

// Placed props from map.json (editable): standalone trees & benches.
function Props() {
  return (
    <>
      {PROPS.map((p, i) => p.type === "tree"
        ? <Tree key={i} x={p.x} z={p.z} />
        : p.type === "lamp"
          ? <StreetLamp key={i} x={p.x} z={p.z} />
          : <Bench key={i} x={p.x} z={p.z} ry={p.ry ?? 0} />)}
    </>
  );
}

function Tree({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.2, 0]} castShadow><cylinderGeometry args={[0.15, 0.2, 2.4]} /><meshStandardMaterial color="#4a3222" /></mesh>
      <mesh position={[0, 3, 0]} castShadow><icosahedronGeometry args={[1.4, 0]} /><meshStandardMaterial color="#2c4f28" flatShading /></mesh>
      {/* snow resting on the canopy */}
      <mesh position={[0, 3.55, 0]}><icosahedronGeometry args={[1.25, 0]} /><meshStandardMaterial color="#eef3fb" flatShading transparent opacity={0.85} /></mesh>
    </group>
  );
}

// Gentle drifting snowfall: one Points cloud, animated by wrapping flakes back to the top.
function Snow() {
  const ref = useRef<THREE.Points>(null);
  const N = 1100, SPANX = 640, SPANZ = 320, CX = 180, CZ = -10, TOP = 60; // covers the whole route
  const positions = useMemo(() => {
    const a = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      a[i * 3] = CX + (Math.random() - 0.5) * SPANX;
      a[i * 3 + 1] = Math.random() * TOP;
      a[i * 3 + 2] = CZ + (Math.random() - 0.5) * SPANZ;
    }
    return a;
  }, []);
  useFrame((s, d) => {
    const geo = ref.current?.geometry;
    if (!geo) return;
    const p = geo.attributes["position"] as THREE.BufferAttribute;
    const dt = Math.min(d, 0.05);
    for (let i = 0; i < N; i++) {
      let y = p.getY(i) - dt * (1.5 + (i % 5) * 0.3); // gentle, cozy fall
      let x = p.getX(i) + Math.sin(s.clock.elapsedTime * 0.5 + i) * dt * 0.35;
      let z = p.getZ(i);
      if (y < 0) {
        y = TOP;
        x = CX + (Math.random() - 0.5) * SPANX;
        z = CZ + (Math.random() - 0.5) * SPANZ;
      }
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={0.32} sizeAttenuation transparent opacity={0.85} depthWrite={false} />
    </points>
  );
}

// A flight of entrance steps facing +z (bottom step furthest out, toward the player).
function Stairs({ width = 16, steps = 5, z = 0 }: { width?: number; steps?: number; z?: number }) {
  return (
    <group position={[0, 0, z]}>
      {Array.from({ length: steps }).map((_, i) => {
        const h = 0.35;
        return (
          <mesh key={i} position={[0, h / 2 + i * h, (steps - i) * 0.7]} receiveShadow castShadow>
            <boxGeometry args={[width - i * 0.8, h, 1.4]} />
            <meshStandardMaterial color="#d7cdb8" roughness={0.9} />
          </mesh>
        );
      })}
      {/* thin snow on the lowest steps */}
      <mesh position={[0, 0.36, steps * 0.7]}><boxGeometry args={[width - 0.5, 0.04, 1.3]} /><meshStandardMaterial color="#eef3fb" roughness={1} transparent opacity={0.8} /></mesh>
    </group>
  );
}

// A glorious arched portal with a gilded double door, facing +z.
function GrandArch({ y = 0, h = 9, w = 6, color = "#efe7d2" }: { y?: number; h?: number; w?: number; color?: string }) {
  return (
    <group position={[0, y, 0]}>
      {/* piers */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2), h / 2, 0]} castShadow><boxGeometry args={[1.4, h, 2]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
      ))}
      {/* semicircular arch */}
      <mesh position={[0, h, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[w / 2, 0.7, 10, 24, Math.PI]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>
      {/* keystone + pediment */}
      <mesh position={[0, h + w / 2, 0.1]}><boxGeometry args={[1.2, 1.4, 1.4]} /><meshStandardMaterial color="#b89a4a" metalness={0.5} roughness={0.4} /></mesh>
      {/* gilded double doors */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 4), h / 2 - 0.4, 0.6]} castShadow>
          <boxGeometry args={[w / 2 - 0.3, h - 1.6, 0.3]} />
          <meshStandardMaterial color="#6e4a1f" metalness={0.3} roughness={0.5} />
        </mesh>
      ))}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.3, h / 2 - 0.4, 0.8]}><boxGeometry args={[0.12, 1, 0.1]} /><meshStandardMaterial color="#d8b24a" metalness={0.8} roughness={0.2} /></mesh>)}
    </group>
  );
}

function Museum() {
  // Neo-renaissance National Museum behind the statue, entrance facing south (+z) to the player.
  return (
    <group position={[MUSEUM.x, 0, MUSEUM.z]}>
      <mesh position={[0, 9, 0]} castShadow><boxGeometry args={[60, 18, 14]} /><meshStandardMaterial color="#d8c6a2" roughness={0.8} /></mesh>
      {/* corner pavilions + central avant-corps */}
      {[-26, 26].map((x) => <mesh key={x} position={[x, 11, 2]} castShadow><boxGeometry args={[10, 22, 15]} /><meshStandardMaterial color="#cdbb97" roughness={0.8} /></mesh>)}
      <mesh position={[0, 12, 3]} castShadow><boxGeometry args={[20, 24, 14]} /><meshStandardMaterial color="#d8c6a2" roughness={0.8} /></mesh>
      {/* cornice snow */}
      <mesh position={[0, 18.3, 0]}><boxGeometry args={[60.4, 0.6, 14.4]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
      {[-26, 26].map((x) => <mesh key={x} position={[x, 22.4, 2]}><boxGeometry args={[10.4, 0.6, 15.4]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>)}
      {/* golden dome */}
      <mesh position={[0, 24.5, 3]}><cylinderGeometry args={[5, 6, 5, 20]} /><meshStandardMaterial color="#cdbb97" /></mesh>
      <mesh position={[0, 29, 3]}><sphereGeometry args={[5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#b89a4a" metalness={0.7} roughness={0.3} /></mesh>
      <mesh position={[0, 29.1, 3]}><sphereGeometry args={[5.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 5]} /><meshStandardMaterial color="#eef3fb" roughness={1} transparent opacity={0.9} /></mesh>
      <mesh position={[0, 34.5, 3]}><coneGeometry args={[0.4, 2, 8]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} /></mesh>
      {/* entrance colonnade facing the player */}
      {[-12, -6, 0, 6, 12].map((x) => (
        <group key={x} position={[x, 0, 10.5]}>
          <mesh position={[0, 6, 0]} castShadow><cylinderGeometry args={[0.55, 0.6, 12, 12]} /><meshStandardMaterial color="#efe7d2" /></mesh>
          <mesh position={[0, 12.3, 0]}><boxGeometry args={[1.5, 0.6, 1.5]} /><meshStandardMaterial color="#efe7d2" /></mesh>
        </group>
      ))}
      <mesh position={[0, 13.4, 10.6]}><boxGeometry args={[28, 1, 1]} /><meshStandardMaterial color="#efe7d2" /></mesh>
      {/* arches spanning the colonnade */}
      {[-9, -3, 3, 9].map((x) => (
        <mesh key={x} position={[x, 12.3, 10.5]} rotation-y={Math.PI / 2} rotation-x={Math.PI / 2}><torusGeometry args={[2.4, 0.3, 8, 14, Math.PI]} /><meshStandardMaterial color="#efe7d2" /></mesh>
      ))}
      <mesh position={[0, 15.4, 10.9]} rotation-x={0.5}><boxGeometry args={[30, 0.4, 3]} /><meshStandardMaterial color="#9c4733" roughness={0.9} /></mesh>
      {/* grand arched portal + gilded doors, set into the facade behind the colonnade */}
      <group position={[0, 0, 8.5]}><GrandArch y={0} h={11} w={7} color="#e6dcc2" /></group>
      {/* --- raised entrance podium (reached only by the side staircases, no front steps) --- */}
      <mesh position={[0, 3, 7]} castShadow><boxGeometry args={[16, 6, 7]} /><meshStandardMaterial color="#d8c6a2" roughness={0.8} /></mesh>
      {/* gorgeous double-height gilded door, up on the podium */}
      <mesh position={[0, 7.5, 10.4]}><boxGeometry args={[5, 9, 0.4]} /><meshStandardMaterial color="#e6dcc2" /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.1, 7, 10.65]} castShadow><boxGeometry args={[1.9, 8, 0.3]} /><meshStandardMaterial color="#7a5a24" metalness={0.5} roughness={0.35} /></mesh>
      ))}
      <mesh position={[0, 11.8, 10.7]} rotation-x={Math.PI / 2}><torusGeometry args={[2.5, 0.35, 10, 18, Math.PI]} /><meshStandardMaterial color="#b89a4a" metalness={0.7} roughness={0.25} /></mesh>
      {[-0.5, 0.5].map((s) => <mesh key={s} position={[s, 7, 10.85]}><boxGeometry args={[0.12, 1.4, 0.12]} /><meshStandardMaterial color="#d8b24a" metalness={0.8} /></mesh>)}
      {/* grand staircases flanking the podium — ascend from the plaza up to the entry (y≈6) */}
      {[-10.5, 10.5].map((sx) => (
        <group key={sx} position={[sx, 0, 0]}>
          {Array.from({ length: 12 }).map((_, i) => (
            // step i: higher + closer to the podium as i grows (top step meets podium front z≈10.5)
            <mesh key={i} position={[0, 0.25 + i * 0.5, 16 - i * 0.5]} receiveShadow castShadow>
              <boxGeometry args={[5.5, 0.5, 1.4]} />
              <meshStandardMaterial color="#d7cdb8" roughness={0.9} />
            </mesh>
          ))}
          {/* side balustrade wall */}
          <mesh position={[sx > 0 ? 2.6 : -2.6, 3, 11]}><boxGeometry args={[0.4, 6, 12]} /><meshStandardMaterial color="#cfc5ad" roughness={0.9} /></mesh>
        </group>
      ))}
      {/* --- large semicircular fountain in front of the museum (flat edge toward the plaza) --- */}
      <group position={[0, 0, 26]} rotation-y={Math.PI}>
        {/* basin rim (half ring) */}
        <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[10, 10.5, 1, 32, 1, false, 0, Math.PI]} /><meshStandardMaterial color="#b7b0a2" roughness={0.9} /></mesh>
        {/* water surface, same half, just inside the rim */}
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.85, 0]}><circleGeometry args={[9.4, 32, 0, Math.PI]} /><meshStandardMaterial color="#5f7f93" metalness={0.4} roughness={0.15} emissive="#2a4a5a" emissiveIntensity={0.2} /></mesh>
        {/* tiered central spout on the flat edge */}
        <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.7, 1, 2.2, 16]} /><meshStandardMaterial color="#9a8f7c" roughness={0.9} /></mesh>
        <mesh position={[0, 2.9, 0]}><cylinderGeometry args={[2.6, 0.7, 0.4, 24]} /><meshStandardMaterial color="#9a8f7c" roughness={0.9} /></mesh>
        <mesh position={[0, 3.9, 0]}><cylinderGeometry args={[0.35, 0.6, 1.6, 12]} /><meshStandardMaterial color="#9a8f7c" roughness={0.9} /></mesh>
        <mesh position={[0, 4.8, 0]}><sphereGeometry args={[0.45, 12, 12]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} /></mesh>
      </group>
      {/* --- extra detail: pediment statues, flagpoles with banners, side-wing window rows, fountains --- */}
      {[-26, 26].map((x) => (
        <group key={x} position={[x, 23, 8]}>
          <mesh position={[0, 0.9, 0]}><boxGeometry args={[0.6, 1.8, 0.6]} /><meshStandardMaterial color="#cfc5ad" roughness={0.9} /></mesh>
          <mesh position={[0, 2, 0]}><sphereGeometry args={[0.4, 10, 8]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} /></mesh>
        </group>
      ))}
      {[-10, 10].map((x) => (
        <group key={x} position={[x, 14, 11]}>
          <mesh position={[0, 3, 0]}><cylinderGeometry args={[0.08, 0.08, 6]} /><meshStandardMaterial color="#8a8f98" metalness={0.5} /></mesh>
          <mesh position={[0.9, 5, 0]}><boxGeometry args={[1.8, 1.1, 0.05]} /><meshStandardMaterial color="#b4302a" roughness={0.7} /></mesh>
        </group>
      ))}
      {/* decorative window rows on the wings */}
      {[-26, 26].map((wx) => [5, 9, 13, 16].map((wy) => [-3, 0, 3].map((o) => (
        <mesh key={`${wx}:${wy}:${o}`} position={[wx + o, wy, 9.6]}><boxGeometry args={[1.4, 2.2, 0.2]} /><meshStandardMaterial color="#6a7a86" emissive="#2a3a46" emissiveIntensity={0.25} metalness={0.3} roughness={0.2} /></mesh>
      ))))}
      {/* twin fountains flanking the stairs */}
      {[-14, 14].map((x) => (
        <group key={x} position={[x, 0, 16]}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[2, 2.2, 0.6, 20]} /><meshStandardMaterial color="#b7b0a2" roughness={0.9} /></mesh>
          <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[1.7, 1.7, 0.2, 20]} /><meshStandardMaterial color="#5f7f93" metalness={0.4} roughness={0.2} /></mesh>
          <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.15, 0.2, 1.4, 10]} /><meshStandardMaterial color="#9a8f7c" /></mesh>
        </group>
      ))}
      <FancyText position={[0, 13.9, 11.1]} size={1.3} color="#4a3a24" flat>NÁRODNÍ MUZEUM</FancyText>
    </group>
  );
}

function StVaclav() {
  // St Wenceslas on horseback with a lance — bronze, on a tall granite plinth.
  return (
    <group position={[STATUE.x, 0, STATUE.z]}>
      <mesh position={[0, 2, 0]} castShadow><boxGeometry args={[4, 4, 7]} /><meshStandardMaterial color="#7f8690" roughness={0.7} /></mesh>
      <mesh position={[0, 4.15, 0]}><boxGeometry args={[4.3, 0.3, 7.3]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
      {/* horse body + legs + neck + head */}
      <group position={[0, 4.3, 0]}>
        <mesh position={[0, 2.2, 0]} castShadow><boxGeometry args={[1.3, 1.6, 3.6]} /><meshStandardMaterial color="#45655a" metalness={0.6} roughness={0.5} /></mesh>
        {[[-0.45, 1.4], [0.45, 1.4], [-0.45, -1.4], [0.45, -1.4]].map(([lx, lz], i) => (
          <mesh key={i} position={[lx as number, 0.9, lz as number]}><boxGeometry args={[0.35, 1.8, 0.35]} /><meshStandardMaterial color="#3e5a4c" metalness={0.6} /></mesh>
        ))}
        <mesh position={[0, 3, 1.8]} rotation-x={-0.5} castShadow><boxGeometry args={[0.9, 1.6, 0.9]} /><meshStandardMaterial color="#45655a" metalness={0.6} /></mesh>
        <mesh position={[0, 3.9, 2.3]}><boxGeometry args={[0.7, 0.8, 1.1]} /><meshStandardMaterial color="#45655a" metalness={0.6} /></mesh>
        {/* rider */}
        <mesh position={[0, 3.5, -0.2]} castShadow><boxGeometry args={[0.8, 1.4, 0.8]} /><meshStandardMaterial color="#3e5a4c" metalness={0.6} /></mesh>
        <mesh position={[0, 4.5, -0.2]}><boxGeometry args={[0.5, 0.6, 0.5]} /><meshStandardMaterial color="#45655a" metalness={0.6} /></mesh>
        {/* lance */}
        <mesh position={[0.5, 4.2, 0.3]} rotation-z={0.15}><cylinderGeometry args={[0.06, 0.06, 6]} /><meshStandardMaterial color="#2f3b34" metalness={0.7} /></mesh>
      </group>
    </group>
  );
}

function MandS() {
  // Storefront faces the street (−x side), toward the median the player walks.
  return (
    <group position={[MS_SHOP.x + 7, 0, MS_SHOP.z]}>
      <mesh position={[0, 7, 0]} castShadow><boxGeometry args={[14, 14, 18]} /><meshStandardMaterial color="#efe9df" roughness={0.6} /></mesh>
      <mesh position={[0, 14.2, 0]}><boxGeometry args={[14.4, 0.5, 18.4]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
      {/* green fascia + glazing on the street side */}
      <mesh position={[-7.05, 9.2, 0]}><boxGeometry args={[0.3, 1.6, 16]} /><meshStandardMaterial color={MS.green} /></mesh>
      <mesh position={[-7.05, 4, 0]}><boxGeometry args={[0.1, 7, 15]} /><meshStandardMaterial color={MS.glass} metalness={0.3} roughness={0.1} transparent opacity={0.4} /></mesh>
      {/* entrance: green surround + glass double doors with brass handles (faces the street) */}
      <mesh position={[-7.15, 3.2, 0]}><boxGeometry args={[0.3, 6.4, 4.4]} /><meshStandardMaterial color={MS.green} roughness={0.6} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[-7.3, 3, s * 0.95]}>
          <mesh><boxGeometry args={[0.12, 5.2, 1.8]} /><meshStandardMaterial color={MS.glass} metalness={0.4} roughness={0.08} transparent opacity={0.5} /></mesh>
          <mesh position={[-0.04, 0, -s * 0.6]}><boxGeometry args={[0.1, 1, 0.08]} /><meshStandardMaterial color={MS.brass} metalness={0.8} /></mesh>
        </group>
      ))}
      <mesh position={[-7.2, 6.1, 0]}><boxGeometry args={[0.2, 0.8, 4]} /><meshStandardMaterial color={MS.green} /></mesh>
      <FancyText position={[-7.45, 6.1, 0]} rotateY={-Math.PI / 2} size={0.4} color={MS.cream} flat>VSTUP</FancyText>
      <FancyText position={[-7.3, 9.2, 0]} rotateY={-Math.PI / 2} size={1.1} color={MS.cream} flat>MARKS &amp; SPENCER</FancyText>
    </group>
  );
}

function Theatre() {
  // National Theatre — in the forecourt to the left; entrance colonnade faces the approach (+z).
  // Group rotated so its −x face (the arcade) points toward +z (the player).
  return (
    <group position={[THEATRE.x, 0, THEATRE.z - 18]} rotation-y={Math.PI / 2}>
      <mesh position={[0, 11, 0]} castShadow><boxGeometry args={[22, 22, 30]} /><meshStandardMaterial color="#cdbb97" roughness={0.7} /></mesh>
      {/* gilded trapezoid roof + snow */}
      <mesh position={[0, 24, 0]}><boxGeometry args={[18, 6, 26]} /><meshStandardMaterial color="#8a6a3a" metalness={0.5} roughness={0.4} /></mesh>
      <mesh position={[0, 27.2, 0]}><boxGeometry args={[18.2, 0.5, 26.2]} /><meshStandardMaterial color="#eef3fb" roughness={1} /></mesh>
      {/* quadriga + attic */}
      <mesh position={[-7, 28, 0]}><boxGeometry args={[3, 2, 4]} /><meshStandardMaterial color="#b89a4a" metalness={0.8} roughness={0.2} /></mesh>
      {/* gilded cornice band + corner statues */}
      <mesh position={[0, 21.6, 0]}><boxGeometry args={[22.4, 0.6, 30.4]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} roughness={0.3} /></mesh>
      {[-13, 13].map((z) => (
        <group key={z} position={[-11, 22.4, z]}>
          <mesh position={[0, 1, 0]}><boxGeometry args={[0.7, 2, 0.7]} /><meshStandardMaterial color="#cfc5ad" roughness={0.9} /></mesh>
          <mesh position={[0, 2.2, 0]}><sphereGeometry args={[0.45, 10, 8]} /><meshStandardMaterial color="#b89a4a" metalness={0.6} /></mesh>
        </group>
      ))}
      {/* upper-floor arched windows */}
      {[-9, -3, 3, 9].map((z) => (
        <group key={z} position={[-11.1, 15, z]}>
          <mesh><boxGeometry args={[0.3, 4, 1.8]} /><meshStandardMaterial color="#5f7f93" emissive="#2a3a46" emissiveIntensity={0.3} metalness={0.3} roughness={0.2} /></mesh>
          <mesh position={[0, 2.1, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.9, 0.18, 8, 12, Math.PI]} /><meshStandardMaterial color="#efe7d2" /></mesh>
        </group>
      ))}
      {/* entrance arcade facing the player (−x face): columns + arches overhead */}
      {[-10, -5, 0, 5, 10].map((z) => (
        <group key={z} position={[-11.2, 0, z]}>
          <mesh position={[0, 6, 0]} castShadow><cylinderGeometry args={[0.6, 0.65, 12, 12]} /><meshStandardMaterial color="#efe7d2" /></mesh>
          <mesh position={[0, 12.4, 0]}><boxGeometry args={[1.6, 0.5, 1.6]} /><meshStandardMaterial color="#e6dcc2" /></mesh>
        </group>
      ))}
      {/* arches spanning between the columns */}
      {[-7.5, -2.5, 2.5, 7.5].map((z) => (
        <mesh key={z} position={[-11.2, 12, z]} rotation-x={Math.PI / 2}><torusGeometry args={[2, 0.28, 8, 14, Math.PI]} /><meshStandardMaterial color="#efe7d2" /></mesh>
      ))}
      <mesh position={[-11.4, 13, 0]}><boxGeometry args={[1, 1, 24]} /><meshStandardMaterial color="#efe7d2" /></mesh>
      {/* grand arch + gilded doors and sweeping steps at the entrance (local −x face) */}
      <group rotation-y={-Math.PI / 2} position={[-10.5, 0, 0]}><GrandArch y={0} h={12} w={7} color="#e6dcc2" /></group>
      <group rotation-y={-Math.PI / 2} position={[-13.5, 0, 0]}><Stairs width={20} steps={5} /></group>
      <FancyText position={[-11.6, 16, 0]} rotateY={-Math.PI / 2} size={1.3} color="#5a2d22" flat>NÁRODNÍ DIVADLO</FancyText>
    </group>
  );
}

export function Person({ shirt, pants, skin = "#e0b08a", hair = "#3b2717", dress, groupRef, speedRef }: {
  shirt: string; pants: string; skin?: string; hair?: string; dress?: boolean;
  groupRef?: React.RefObject<THREE.Group | null>; speedRef?: { current: number };
}) {
  const lA = useRef<THREE.Group>(null), rA = useRef<THREE.Group>(null), lL = useRef<THREE.Group>(null), rL = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, d) => {
    const sp = speedRef?.current ?? 0;
    t.current += Math.min(d, 0.05) * sp * 1.4;
    const a = Math.sin(t.current) * Math.min(1, Math.abs(sp) / 6) * 0.8;
    if (lA.current) lA.current.rotation.x = a;
    if (rA.current) rA.current.rotation.x = -a;
    if (lL.current) lL.current.rotation.x = -a;
    if (rL.current) rL.current.rotation.x = a;
  });
  return (
    <group ref={groupRef ?? null}>
      {dress ? (
        <mesh position={[0, 0.85, 0]} castShadow><coneGeometry args={[0.55, 1.6, 12]} /><meshStandardMaterial color={shirt} roughness={0.5} /></mesh>
      ) : (
        <>
          <group ref={lL} position={[-0.15, 0.9, 0]}><mesh position={[0, -0.45, 0]} castShadow><boxGeometry args={[0.22, 0.9, 0.24]} /><meshStandardMaterial color={pants} /></mesh></group>
          <group ref={rL} position={[0.15, 0.9, 0]}><mesh position={[0, -0.45, 0]} castShadow><boxGeometry args={[0.22, 0.9, 0.24]} /><meshStandardMaterial color={pants} /></mesh></group>
        </>
      )}
      <mesh position={[0, 1.3, 0]} castShadow><boxGeometry args={[0.55, 0.75, 0.3]} /><meshStandardMaterial color={shirt} /></mesh>
      <group ref={lA} position={[-0.36, 1.62, 0]}><mesh position={[0, -0.35, 0]} castShadow><boxGeometry args={[0.16, 0.7, 0.18]} /><meshStandardMaterial color={dress ? skin : shirt} /></mesh></group>
      <group ref={rA} position={[0.36, 1.62, 0]}><mesh position={[0, -0.35, 0]} castShadow><boxGeometry args={[0.16, 0.7, 0.18]} /><meshStandardMaterial color={dress ? skin : shirt} /></mesh></group>
      <mesh position={[0, 1.9, 0]} castShadow><boxGeometry args={[0.34, 0.38, 0.34]} /><meshStandardMaterial color={skin} /></mesh>
      <mesh position={[0, 2.12, dress ? -0.05 : 0]}><boxGeometry args={[0.37, dress ? 0.2 : 0.1, dress ? 0.42 : 0.37]} /><meshStandardMaterial color={hair} /></mesh>
      {dress && <mesh position={[0, 1.65, -0.2]}><boxGeometry args={[0.36, 0.6, 0.08]} /><meshStandardMaterial color={hair} /></mesh>}
    </group>
  );
}

function Marker({ x, z, color }: { x: number; z: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => { if (ref.current) { ref.current.position.y = 1.2 + Math.sin(s.clock.elapsedTime * 3) * 0.2; ref.current.rotation.y += 0.03; } });
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]}><ringGeometry args={[1.4, 1.9, 24]} /><meshBasicMaterial color={color} transparent opacity={0.8} /></mesh>
      <mesh ref={ref}><octahedronGeometry args={[0.45]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} /></mesh>
    </group>
  );
}

// A little 3D confection per sweet id, so the shelf shows real-looking treats.
function Sweet3D({ id, dim }: { id: string; dim?: boolean }) {
  const o = dim ? 0.4 : 1;
  switch (id) {
    case "pistachio-croissant": // curved croissant with a pistachio-green dusting
      return (
        <group rotation-y={0.4}>
          <mesh castShadow rotation-x={Math.PI / 2}><torusGeometry args={[0.26, 0.14, 10, 18, Math.PI * 1.2]} /><meshStandardMaterial color="#d7a861" roughness={0.6} transparent opacity={o} /></mesh>
          <mesh position={[0, 0.12, 0]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#9cbf5a" roughness={0.7} transparent opacity={o} /></mesh>
        </group>
      );
    case "sprinkle-muffin": // muffin base + domed top with sprinkles
      return (
        <group>
          <mesh castShadow><cylinderGeometry args={[0.22, 0.3, 0.3, 16]} /><meshStandardMaterial color="#b98a52" roughness={0.8} transparent opacity={o} /></mesh>
          <mesh position={[0, 0.22, 0]}><sphereGeometry args={[0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#e8c0cf" roughness={0.6} transparent opacity={o} /></mesh>
          {(["#d86a7a", "#5aa0c8", "#6bbf8a", "#e4a03a"] as const).map((col, i) => (
            <mesh key={i} position={[Math.cos(i * 1.6) * 0.14, 0.34, Math.sin(i * 1.6) * 0.14]}><boxGeometry args={[0.05, 0.02, 0.02]} /><meshStandardMaterial color={col} transparent opacity={o} /></mesh>
          ))}
        </group>
      );
    case "pudding": // wobbly caramel pudding (flan)
      return (
        <group>
          <mesh castShadow><cylinderGeometry args={[0.22, 0.32, 0.34, 18]} /><meshStandardMaterial color="#e7c27a" roughness={0.4} transparent opacity={o} /></mesh>
          <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.23, 0.23, 0.04, 18]} /><meshStandardMaterial color="#9c5a24" roughness={0.3} transparent opacity={o} /></mesh>
        </group>
      );
    case "vanilla-icecream": // cone + two scoops
      return (
        <group>
          <mesh castShadow position={[0, -0.05, 0]} rotation-x={Math.PI}><coneGeometry args={[0.16, 0.4, 14]} /><meshStandardMaterial color="#d7a861" roughness={0.7} transparent opacity={o} /></mesh>
          <mesh position={[0, 0.18, 0]}><sphereGeometry args={[0.17, 14, 12]} /><meshStandardMaterial color="#f7efdc" roughness={0.5} transparent opacity={o} /></mesh>
          <mesh position={[0, 0.34, 0]}><sphereGeometry args={[0.13, 14, 12]} /><meshStandardMaterial color="#f7efdc" roughness={0.5} transparent opacity={o} /></mesh>
        </group>
      );
    case "white-choc-lemon": // pale cookie with a lemon-zest look
      return (
        <mesh castShadow rotation-x={Math.PI / 2}><cylinderGeometry args={[0.34, 0.36, 0.12, 20]} /><meshStandardMaterial color="#efe3b0" roughness={0.8} transparent opacity={o} /></mesh>
      );
    case "choco-bar": // segmented chocolate bar
      return (
        <group rotation-x={-0.5}>
          <mesh castShadow><boxGeometry args={[0.6, 0.1, 0.4]} /><meshStandardMaterial color="#4a2c18" roughness={0.5} transparent opacity={o} /></mesh>
          {([-0.15, 0.15] as const).map((sx) => ([-0.1, 0.1] as const).map((sz) => (
            <mesh key={`${sx}:${sz}`} position={[sx, 0.06, sz]}><boxGeometry args={[0.24, 0.04, 0.16]} /><meshStandardMaterial color="#5a3620" transparent opacity={o} /></mesh>
          )))}
        </group>
      );
    default:
      return <mesh castShadow><boxGeometry args={[0.5, 0.3, 0.5]} /><meshStandardMaterial color="#d8a15a" transparent opacity={o} /></mesh>;
  }
}

// A small café table with two chairs, optional seated patrons, M&S colourway.
function CafeTable({ x, z, ry = 0, seats = [], treat }: {
  x: number; z: number; ry?: number;
  seats?: { top: string; hair?: string; skin?: string }[];
  treat?: "coffee" | "sweet";
}) {
  const chairs = [{ p: [-1.1, 0] as const, face: Math.PI / 2 }, { p: [1.1, 0.3] as const, face: -Math.PI / 2 }];
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      {/* round light-wood table on a slim pedestal */}
      <mesh position={[0, 1.05, 0]} castShadow><cylinderGeometry args={[0.7, 0.7, 0.08, 20]} /><meshStandardMaterial color={MS.wood} roughness={0.5} /></mesh>
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.08, 0.12, 1, 12]} /><meshStandardMaterial color={MS.woodDark} metalness={0.2} /></mesh>
      <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[0.4, 0.4, 0.08, 16]} /><meshStandardMaterial color={MS.woodDark} metalness={0.2} /></mesh>
      {chairs.map((ch, i) => (
        <group key={i} position={[ch.p[0], 0, ch.p[1]]}>
          <mesh position={[0, 0.5, 0]} castShadow><cylinderGeometry args={[0.28, 0.28, 0.1, 16]} /><meshStandardMaterial color={MS.green} roughness={0.6} /></mesh>
          <mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.05, 0.07, 0.5, 10]} /><meshStandardMaterial color={MS.woodDark} /></mesh>
          <mesh position={[0, 0.85, ch.p[1] > 0.15 ? 0.26 : -0.26]}><boxGeometry args={[0.5, 0.6, 0.08]} /><meshStandardMaterial color={MS.green} /></mesh>
          {seats[i] && (
            <group position={[0, 0, 0]} rotation-y={ch.p[0] < 0 ? Math.PI / 2 : -Math.PI / 2}>
              <SeatedPerson {...seats[i]!} />
            </group>
          )}
        </group>
      ))}
      {/* what they're having */}
      {treat === "coffee" && <mesh position={[0.2, 1.15, 0.1]}><cylinderGeometry args={[0.1, 0.08, 0.14, 12]} /><meshStandardMaterial color={MS.cream} /></mesh>}
      {treat === "sweet" && (
        <group position={[-0.15, 1.13, -0.05]}>
          <mesh><cylinderGeometry args={[0.16, 0.17, 0.03, 16]} /><meshStandardMaterial color={MS.cream} /></mesh>
          <mesh position={[0, 0.06, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.1, 0.11, 0.06, 14]} /><meshStandardMaterial color="#6b4a33" /></mesh>
        </group>
      )}
    </group>
  );
}

// Café / coffee bar built around a stylised La Marzocco machine — cafeteria corner.
function CoffeeBar() {
  return (
    <group position={[COFFEE_BAR.x, 0, COFFEE_BAR.z - 3]}>
      {/* long bar counter with a light-wood front and stone top */}
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow><boxGeometry args={[9, 1.8, 2.4]} /><meshStandardMaterial color={MS.wood} roughness={0.6} /></mesh>
      <mesh position={[0, 1.86, 0]}><boxGeometry args={[9.2, 0.14, 2.6]} /><meshStandardMaterial color={MS.stone} roughness={0.4} /></mesh>
      {/* green base band + brass foot rail */}
      <mesh position={[0, 0.3, 1.22]}><boxGeometry args={[9, 0.5, 0.08]} /><meshStandardMaterial color={MS.green} /></mesh>
      <mesh position={[0, 0.4, 1.35]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.05, 0.05, 9, 10]} /><meshStandardMaterial color={MS.brass} metalness={0.8} roughness={0.3} /></mesh>

      {/* --- La Marzocco espresso machine (left of the bar) — M&S green livery --- */}
      <group position={[-2.6, 0, -0.3]} scale={0.95}>
        <mesh position={[0, 2.55, -0.2]} castShadow><boxGeometry args={[3.2, 1.3, 1.5]} /><meshStandardMaterial color="#d7dce3" metalness={0.9} roughness={0.2} /></mesh>
        <mesh position={[-1.65, 2.55, -0.2]}><boxGeometry args={[0.12, 1.2, 1.4]} /><meshStandardMaterial color={MS.green} metalness={0.3} roughness={0.4} /></mesh>
        <mesh position={[1.65, 2.55, -0.2]}><boxGeometry args={[0.12, 1.2, 1.4]} /><meshStandardMaterial color={MS.green} metalness={0.3} roughness={0.4} /></mesh>
        {[-0.8, 0.8].map((x) => (
          <group key={x} position={[x, 1.95, 0.6]}>
            <mesh><cylinderGeometry args={[0.17, 0.17, 0.5]} /><meshStandardMaterial color="#c9ced6" metalness={0.9} roughness={0.2} /></mesh>
            <mesh position={[0, -0.35, 0.15]} rotation-x={0.3}><cylinderGeometry args={[0.07, 0.07, 0.6]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
          </group>
        ))}
        <mesh position={[1.45, 2.25, 0.5]} rotation-z={0.4}><cylinderGeometry args={[0.04, 0.04, 1]} /><meshStandardMaterial color="#c9ced6" metalness={0.9} roughness={0.2} /></mesh>
      </group>
      <FancyText position={[-2.6, 2.9, -0.9]} rotateY={0} size={0.24} color={MS.green} flat>la marzocco</FancyText>

      {/* --- grinder + stacked cups (right of the machine) --- */}
      <group position={[0.3, 1.95, 0]}>
        <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.5, 1, 0.5]} /><meshStandardMaterial color={MS.green} metalness={0.3} roughness={0.5} /></mesh>
        <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.22, 0.22, 0.4, 12]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
      </group>
      {/* stacked cups */}
      {[0, 1, 2].map((r) => (
        <group key={r} position={[1.4 + r * 0.45, 2.0, -0.3]}>
          {[0, 1, 2].map((s) => (
            <mesh key={s} position={[0, s * 0.16, 0]}><cylinderGeometry args={[0.12, 0.1, 0.15, 12]} /><meshStandardMaterial color={MS.cream} roughness={0.5} /></mesh>
          ))}
        </group>
      ))}

      {/* --- pastry display case on the counter (right end) --- */}
      <group position={[3.2, 2.1, 0]}>
        <mesh><boxGeometry args={[1.8, 0.9, 1.6]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.28} metalness={0.2} roughness={0.05} /></mesh>
        <mesh position={[0, -0.42, 0]}><boxGeometry args={[1.8, 0.08, 1.6]} /><meshStandardMaterial color={MS.stone} metalness={0.3} /></mesh>
        {[-0.5, 0, 0.5].map((px) => (
          <mesh key={px} position={[px, -0.3, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.16, 0.17, 0.1, 16]} /><meshStandardMaterial color={px === 0 ? "#6b4a33" : "#d9a86a"} roughness={0.7} /></mesh>
        ))}
      </group>

      {/* --- menu board on the wall behind (M&S green) --- */}
      <group position={[0, 4.4, -1.4]}>
        <mesh position={[0, 0, 0.06]}><boxGeometry args={[4.3, 2.3, 0.08]} /><meshStandardMaterial color={MS.cream} roughness={0.7} /></mesh>
        <mesh><boxGeometry args={[4, 2, 0.1]} /><meshStandardMaterial color={MS.green} roughness={0.9} /></mesh>
        <Text position={[0, 0.55, 0.12]} fontSize={0.34} color={MS.cream}>M&amp;S CAFÉ</Text>
        <Text position={[0, -0.05, 0.12]} fontSize={0.2} color="#dce8e0" anchorX="center">Espresso · Flat White · Latte</Text>
        <Text position={[0, -0.45, 0.12]} fontSize={0.2} color="#dce8e0" anchorX="center">Cappuccino · Filtr · Chai</Text>
      </group>

      {/* pendant lights over the bar — cream shades, brass stems */}
      {[-2.4, 0, 2.4].map((x) => (
        <group key={x} position={[x, 5.4, 0.4]}>
          <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.01, 0.01, 1.2]} /><meshStandardMaterial color={MS.brass} metalness={0.6} /></mesh>
          <mesh><coneGeometry args={[0.28, 0.4, 16]} /><meshStandardMaterial color={MS.cream} metalness={0.2} /></mesh>
          <mesh position={[0, -0.18, 0]}><sphereGeometry args={[0.1, 10, 10]} /><meshStandardMaterial color="#ffe9b8" emissive="#ffdf9a" emissiveIntensity={1.1} /></mesh>
        </group>
      ))}

      {/* bar stools in front of the counter — light wood + green seat */}
      {[-2.6, -1.3, 0, 1.3].map((x) => (
        <group key={x} position={[x, 0, 2]}>
          <mesh position={[0, 1.25, 0]} castShadow><cylinderGeometry args={[0.3, 0.3, 0.12, 16]} /><meshStandardMaterial color={MS.green} roughness={0.6} /></mesh>
          <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.05, 0.08, 1.25, 10]} /><meshStandardMaterial color={MS.brass} metalness={0.6} /></mesh>
          <mesh position={[0, 0.55, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.22, 0.03, 8, 16]} /><meshStandardMaterial color={MS.brass} metalness={0.6} /></mesh>
        </group>
      ))}

      {/* the newbie barista working behind the bar (M&S green apron), facing the customers */}
      <group position={[2.5, 0, -2]} rotation-y={0}>
        <Person shirt={MS.green} pants="#39414d" hair="#2a1c12" />
      </group>
    </group>
  );
}

// A simple seated figure for café patrons (torso + head + lap), colourway configurable.
function SeatedPerson({ top = "#6b7f74", skin = "#e0b08a", hair = "#3b2717" }: { top?: string; skin?: string; hair?: string }) {
  const arm = useRef<THREE.Group>(null);
  const phase = useRef(Math.random() * 6);
  useFrame((s) => {
    // gentle sip / lean idle
    if (arm.current) arm.current.rotation.x = Math.sin(s.clock.elapsedTime * 1.2 + phase.current) * 0.25 - 0.2;
  });
  return (
    <group>
      <mesh position={[0, 0.95, 0]} castShadow><boxGeometry args={[0.5, 0.7, 0.3]} /><meshStandardMaterial color={top} /></mesh>
      <mesh position={[0, 0.72, 0.2]} rotation-x={1.3}><boxGeometry args={[0.44, 0.5, 0.26]} /><meshStandardMaterial color="#39414d" /></mesh>
      {/* sipping arm */}
      <group ref={arm} position={[0.22, 1.1, 0.1]}>
        <mesh position={[0, -0.2, 0.12]}><boxGeometry args={[0.12, 0.5, 0.12]} /><meshStandardMaterial color={top} /></mesh>
      </group>
      <mesh position={[0, 1.45, 0]} castShadow><boxGeometry args={[0.3, 0.34, 0.3]} /><meshStandardMaterial color={skin} /></mesh>
      <mesh position={[0, 1.66, -0.02]}><boxGeometry args={[0.33, 0.12, 0.33]} /><meshStandardMaterial color={hair} /></mesh>
    </group>
  );
}

// A standing shopper/worker NPC: idle sway + a speech bubble when the hero is close.
function NPC({ x, z, ry = 0, shirt, pants, skin = "#e0b08a", hair = "#3b2717", dress = false, say, heroPos, worldPos }: {
  x: number; z: number; ry?: number; shirt: string; pants: string; skin?: string; hair?: string; dress?: boolean;
  say?: string | undefined; heroPos?: Vec | undefined; worldPos?: Vec | undefined;
}) {
  const g = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Group>(null);
  const phase = useRef(Math.random() * 6);
  const wx = worldPos?.x ?? x, wz = worldPos?.z ?? z; // proximity in world space (for NPCs inside rotated groups)
  useFrame((s) => {
    if (g.current) g.current.rotation.y = ry + Math.sin(s.clock.elapsedTime * 0.8 + phase.current) * 0.12;
    if (bubble.current) {
      const near = !!heroPos && (heroPos.x - wx) ** 2 + (heroPos.z - wz) ** 2 < 49; // within 7u
      bubble.current.visible = !!say && near;
    }
  });
  return (
    <group position={[x, 0, z]}>
      <group ref={g}><Person shirt={shirt} pants={pants} skin={skin} hair={hair} dress={dress} /></group>
      {say && (
        <Billboard ref={bubble} position={[0, 3.6, 0]} visible={false} follow>
          <mesh><boxGeometry args={[Math.min(5, say.length * 0.11) + 0.4, 0.7, 0.05]} /><meshStandardMaterial color="#fbf7ee" /></mesh>
          <mesh position={[0, -0.42, 0]}><coneGeometry args={[0.12, 0.3, 4]} /><meshStandardMaterial color="#fbf7ee" /></mesh>
          <Text position={[0, 0, 0.04]} fontSize={0.2} maxWidth={4.6} textAlign="center" color="#2d2416" anchorX="center" anchorY="middle" material-depthWrite={false}>{say}</Text>
        </Billboard>
      )}
    </group>
  );
}

// A shopper that strolls back and forth along a short path (ping-pong), with leg swing.
function WalkingNPC({ a, b, shirt, pants, skin = "#e0b08a", hair = "#3b2717", speed = 1.6 }: {
  a: [number, number]; b: [number, number]; shirt: string; pants: string; skin?: string; hair?: string; speed?: number;
}) {
  const g = useRef<THREE.Group>(null);
  const sp = useRef(0);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  useFrame((s) => {
    if (!g.current) return;
    const w = speed * 0.08; // slower stroll
    const ph = s.clock.elapsedTime * w;
    const t = (Math.sin(ph) + 1) / 2; // 0..1 ping-pong
    g.current.position.set(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t);
    const c = Math.cos(ph);
    const dir = c >= 0 ? 1 : -1;
    g.current.rotation.y = Math.atan2((b[0] - a[0]) * dir, (b[1] - a[1]) * dir);
    // leg swing tracks true glide speed (units/s) so it never looks like running in place
    sp.current = len * w * Math.abs(c);
  });
  return (
    <group ref={g}>
      <Person shirt={shirt} pants={pants} skin={skin} hair={hair} speedRef={sp} />
    </group>
  );
}


// A clothing rail with hangers of a given colour set (women/kids/men differ).
function ClothingRail({ x, z, ry = 0, colors, kids }: { x: number; z: number; ry?: number; colors: string[]; kids?: boolean }) {
  const h = kids ? 1.0 : 1.6;
  const barY = kids ? 1.6 : 2.4;
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      {/* upright posts + top bar */}
      <mesh position={[-1.5, barY / 2, 0]}><boxGeometry args={[0.08, barY, 0.08]} /><meshStandardMaterial color={MS.brass} metalness={0.5} /></mesh>
      <mesh position={[1.5, barY / 2, 0]}><boxGeometry args={[0.08, barY, 0.08]} /><meshStandardMaterial color={MS.brass} metalness={0.5} /></mesh>
      <mesh position={[0, barY, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 3]} /><meshStandardMaterial color={MS.brass} metalness={0.6} /></mesh>
      {/* garments */}
      {[-1.1, -0.65, -0.2, 0.25, 0.7, 1.15].map((o, j) => (
        <mesh key={o} position={[o, barY - 0.1 - h / 2, 0]} castShadow>
          <boxGeometry args={[0.38, h, 0.26]} />
          <meshStandardMaterial color={colors[j % colors.length]!} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

// A folded-clothes display table.
function ClothesTable({ x, z, colors }: { x: number; z: number; colors: string[] }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.85, 0]} castShadow receiveShadow><boxGeometry args={[2.4, 0.12, 1.4]} /><meshStandardMaterial color={MS.wood} roughness={0.6} /></mesh>
      {[-0.7, 0.7].map((lx) => [-0.4, 0.4].map((lz) => (
        <mesh key={`${lx}:${lz}`} position={[lx, 0.42, lz]}><boxGeometry args={[0.1, 0.85, 0.1]} /><meshStandardMaterial color={MS.woodDark} /></mesh>
      )))}
      {[-0.6, 0.1, 0.8].map((sx, j) => (
        <mesh key={sx} position={[sx, 1.0, 0]}><boxGeometry args={[0.6, 0.22, 1]} /><meshStandardMaterial color={colors[j % colors.length]!} roughness={0.85} /></mesh>
      ))}
    </group>
  );
}

// The two-room M&S interior, drawn only while stage === "inside".
function ShopInterior({ game }: { game: GameState }) {
  const floor = useMemo(() => makeTex((c) => {
    // minimal light stone tiling with soft grout
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const light = (x + y) % 2 === 0;
      c.fillStyle = light ? "#ece6da" : "#ded6c6";
      c.fillRect(x * 32, y * 32, 32, 32);
      c.strokeStyle = "rgba(120,110,95,0.14)"; c.lineWidth = 2;
      c.strokeRect(x * 32, y * 32, 32, 32);
    }
  }, 10, 10), []);
  return (
    <group>
      {/* floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 4]} receiveShadow>
        <planeGeometry args={[40, 44]} />
        <meshStandardMaterial map={floor} roughness={0.9} />
      </mesh>
      {/* ceiling (back-side only, so the follow-camera never clips a solid lid) */}
      <mesh rotation-x={Math.PI / 2} position={[0, 8, 4]}>
        <planeGeometry args={[40, 44]} />
        <meshStandardMaterial color={MS.wall} roughness={1} side={THREE.BackSide} />
      </mesh>
      {/* outer walls — rendered back-side so the wall between you and the room turns see-through */}
      {[
        { p: [0, 4, -15] as const, a: [40, 8, 0.5] as const },
        { p: [-18, 4, 4] as const, a: [0.5, 8, 44] as const },
        { p: [18, 4, 4] as const, a: [0.5, 8, 44] as const },
      ].map((w, k) => (
        <mesh key={k} position={w.p}><boxGeometry args={w.a} /><meshStandardMaterial color={MS.wall} roughness={0.95} side={THREE.BackSide} /></mesh>
      ))}

      {/* === SHOPFRONT (south wall, z=23): green fascia, big windows, entry/exit doors === */}
      <group>
        {/* wall segments either side of / above the glazing */}
        <mesh position={[-13, 4, 23]}><boxGeometry args={[9, 8, 0.5]} /><meshStandardMaterial color={MS.wall} roughness={0.95} /></mesh>
        <mesh position={[13, 4, 23]}><boxGeometry args={[9, 8, 0.5]} /><meshStandardMaterial color={MS.wall} roughness={0.95} /></mesh>
        <mesh position={[0, 6.6, 23]}><boxGeometry args={[18, 2.8, 0.5]} /><meshStandardMaterial color={MS.wall} roughness={0.95} /></mesh>
        {/* green signage fascia with the M&S wordmark */}
        <mesh position={[0, 7.3, 23.3]}><boxGeometry args={[40, 1.4, 0.3]} /><meshStandardMaterial color={MS.green} roughness={0.7} /></mesh>
        <Text position={[0, 7.3, 23.5]} fontSize={0.9} color={MS.cream} letterSpacing={0.1} material-depthWrite={false}>MARKS &amp; SPENCER</Text>
        {/* shop windows (glazing + mullions) flanking the doors */}
        {[-9, 9].map((wx) => (
          <group key={wx} position={[wx, 3, 23]}>
            <mesh><boxGeometry args={[5, 4.6, 0.12]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.3} metalness={0.3} roughness={0.05} /></mesh>
            <mesh><boxGeometry args={[5.2, 4.8, 0.1]} /><meshStandardMaterial color={MS.wood} /></mesh>
            <mesh position={[0, 0, 0.08]}><boxGeometry args={[5, 4.6, 0.12]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.3} metalness={0.3} roughness={0.05} /></mesh>
            {[-1.6, 0, 1.6].map((mx) => <mesh key={mx} position={[mx, 0, 0.12]}><boxGeometry args={[0.1, 4.6, 0.06]} /><meshStandardMaterial color={MS.wood} /></mesh>)}
          </group>
        ))}
        {/* central glass entry/exit doors (double) */}
        {[-1.1, 1.1].map((dx) => (
          <group key={dx} position={[dx, 2.4, 23]}>
            <mesh><boxGeometry args={[2, 4.6, 0.1]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.34} metalness={0.3} roughness={0.05} /></mesh>
            <mesh><boxGeometry args={[2.1, 4.7, 0.08]} /><meshStandardMaterial color={MS.green} /></mesh>
            <mesh position={[0, 0, 0.1]}><boxGeometry args={[1.85, 4.4, 0.1]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.34} metalness={0.3} roughness={0.05} /></mesh>
            <mesh position={[dx > 0 ? -0.7 : 0.7, 0, 0.12]}><boxGeometry args={[0.06, 1.2, 0.08]} /><meshStandardMaterial color={MS.brass} metalness={0.8} /></mesh>
          </group>
        ))}
        <Text position={[0, 5.2, 22.6]} rotation-y={Math.PI} fontSize={0.4} color={MS.green}>VSTUP / EXIT</Text>
      </group>

      {/* === DIVIDER between café/bakery (north) and shop (south): low partitions + archway, kept short so the camera sees over === */}
      {[-11.5, 11.5].map((x) => (
        <mesh key={x} position={[x, 2.1, 4]}><boxGeometry args={[13, 4.2, 0.5]} /><meshStandardMaterial color={MS.wallTrim} roughness={0.95} /></mesh>
      ))}
      {/* green trim cap + wayfinding sign floating over the archway */}
      <mesh position={[0, 4.3, 4]}><boxGeometry args={[10, 0.4, 0.3]} /><meshStandardMaterial color={MS.green} /></mesh>
      <FancyText position={[0, 5, 4]} size={0.42} color={MS.cream} flat>CAFÉ &amp; BAKERY · CLOTHING</FancyText>

      {/* === SPLIT WALL between BAKERY (west) and KÁVÁRNA (east) — low so it reads but never blocks the view === */}
      <mesh position={[0, 2, -9.5]}><boxGeometry args={[0.4, 4, 11]} /><meshStandardMaterial color={MS.wallTrim} roughness={0.95} /></mesh>
      <mesh position={[0, 4.1, -9.5]}><boxGeometry args={[0.5, 0.3, 11]} /><meshStandardMaterial color={MS.green} /></mesh>

      {/* ceiling lights — recessed cream panels */}
      {[-9, 0, 9].map((x) => [-8, 2, 14].map((z) => (
        <mesh key={`${x}:${z}`} position={[x, 7.9, z]}><boxGeometry args={[2.6, 0.08, 1]} /><meshStandardMaterial color={MS.cream} emissive="#fff3d8" emissiveIntensity={0.7} /></mesh>
      )))}

      {/* === BAKERY (north room, west side) === */}
      <FancyText position={[-9, 6.7, -14.2]} size={0.8} color={MS.green} flat>M&amp;S BAKERY</FancyText>

      {/* glass display case full of sweets */}
      <group position={[BAKERY_SHELF.x, 0, BAKERY_SHELF.z - 3]}>
        <mesh position={[0, 0.75, 0]} castShadow receiveShadow><boxGeometry args={[7.5, 1.5, 2]} /><meshStandardMaterial color={MS.wood} roughness={0.6} /></mesh>
        <mesh position={[0, 0.3, 1.02]}><boxGeometry args={[7.5, 0.5, 0.06]} /><meshStandardMaterial color={MS.green} /></mesh>
        <mesh position={[0, 1.52, 0]}><boxGeometry args={[7.7, 0.1, 2.1]} /><meshStandardMaterial color={MS.stone} roughness={0.4} /></mesh>
        <mesh position={[0, 2.25, 0.35]} rotation-x={-0.5}><boxGeometry args={[7.4, 1.5, 0.05]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.22} metalness={0.2} roughness={0.05} /></mesh>
        <mesh position={[0, 2.3, -0.9]}><boxGeometry args={[7.4, 1.4, 0.05]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.22} metalness={0.2} roughness={0.05} /></mesh>
        {[-3.7, 3.7].map((sx) => (
          <mesh key={sx} position={[sx, 2.3, -0.3]}><boxGeometry args={[0.05, 1.5, 1.6]} /><meshStandardMaterial color={MS.glass} transparent opacity={0.22} /></mesh>
        ))}
        {/* two tiers of trays holding the actual sweets */}
        {SWEETS.map((sweet, i) => {
          const picked = game.cookiesPicked.includes(sweet.id);
          const col = i % 3, row = Math.floor(i / 3);
          const px = -2.3 + col * 2.3;
          const pz = -0.5 + row * 0.7;
          const py = 1.62 + row * 0.02;
          return (
            <group key={sweet.id} position={[px, py, pz]}>
              <mesh position={[0, 0, 0]}><boxGeometry args={[1.5, 0.06, 0.9]} /><meshStandardMaterial color={picked ? MS.greenSoft : "#c9ced6"} metalness={0.5} roughness={0.4} /></mesh>
              <group position={[0, 0.18, 0]} scale={0.95}><Sweet3D id={sweet.id} dim={picked} /></group>
              <group position={[0, 0.02, 0.52]} rotation-x={-0.9}>
                <mesh><boxGeometry args={[1.2, 0.3, 0.01]} /><meshStandardMaterial color={MS.cream} /></mesh>
                <Text position={[0, 0, 0.02]} fontSize={0.1} maxWidth={1.1} textAlign="center" color={MS.green}>{sweet.label}</Text>
              </group>
            </group>
          );
        })}
      </group>

      {/* the waitress at the sweet station */}
      <NPC x={-10} z={-13} ry={0} shirt={MS.green} pants="#39414d" hair="#4a3020" skin="#e7b892" heroPos={game.pos} say="¡Recién salido del horno, lásko!" />

      {/* back counter against the west wall */}
      <mesh position={[-13, 1.1, -8]} castShadow receiveShadow><boxGeometry args={[3, 2.2, 10]} /><meshStandardMaterial color={MS.wood} roughness={0.6} /></mesh>
      <mesh position={[-13, 2.25, -8]}><boxGeometry args={[3.2, 0.12, 10.2]} /><meshStandardMaterial color={MS.stone} roughness={0.5} /></mesh>

      {/* stone hearth bread oven on the back wall */}
      <group position={[-9, 0, -14]}>
        <mesh position={[0, 2.2, 0]} castShadow><boxGeometry args={[5, 4.4, 1.6]} /><meshStandardMaterial color={MS.stone} roughness={0.9} /></mesh>
        <mesh position={[0, 1.8, 0.75]}><boxGeometry args={[2.6, 1.8, 0.3]} /><meshStandardMaterial color="#2a1a12" roughness={1} /></mesh>
        <mesh position={[0, 1.8, 0.78]}><boxGeometry args={[2.3, 1.5, 0.1]} /><meshStandardMaterial color="#ff7b32" emissive="#ff5a1a" emissiveIntensity={0.9} /></mesh>
        <pointLight position={[0, 1.8, 1.4]} intensity={0.5} color="#ff8a3c" distance={9} decay={2} />
        <mesh position={[0, 4.8, 0]}><boxGeometry args={[1, 1.2, 1]} /><meshStandardMaterial color="#7f7261" roughness={0.9} /></mesh>
        {[-0.8, -0.3].map((dx) => (
          <mesh key={dx} position={[dx, 3.3, 0.82]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.14, 0.14, 0.08, 14]} /><meshStandardMaterial color={MS.brass} metalness={0.8} roughness={0.3} /></mesh>
        ))}
        <Text position={[1.4, 3.3, 0.85]} fontSize={0.22} color={MS.green}>PEKÁRNA</Text>
      </group>

      {/* wall shelving with loaves & baguettes above the counter */}
      {[-11.5, -9.5].map((sz) => (
        <group key={sz} position={[-16.6, 4.3, sz]} rotation-y={Math.PI / 2}>
          <mesh><boxGeometry args={[3.4, 0.12, 1]} /><meshStandardMaterial color={MS.woodDark} roughness={0.8} /></mesh>
          {[-1, 0, 1].map((o) => (
            <mesh key={o} position={[o, 0.28, 0]} rotation-z={Math.PI / 2} castShadow><capsuleGeometry args={[0.18, 0.5, 4, 8]} /><meshStandardMaterial color={o === 0 ? "#caa36a" : "#b98a52"} roughness={0.8} /></mesh>
          ))}
        </group>
      ))}

      {/* pendant lights over the bakery case — cream + brass */}
      {[-12, -8].map((x) => (
        <group key={x} position={[x, 5.6, -11]}>
          <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.01, 0.01, 1]} /><meshStandardMaterial color={MS.brass} metalness={0.6} /></mesh>
          <mesh><coneGeometry args={[0.3, 0.4, 16]} /><meshStandardMaterial color={MS.green} metalness={0.3} /></mesh>
          <mesh position={[0, -0.18, 0]}><sphereGeometry args={[0.1, 10, 10]} /><meshStandardMaterial color="#ffe9b8" emissive="#ffdf9a" emissiveIntensity={1.1} /></mesh>
        </group>
      ))}

      {/* === KÁVÁRNA (north room, east side): bar + split seating === */}
      <CoffeeBar />
      {/* cluster A near the bar */}
      <CafeTable x={5} z={-3} ry={0.2} seats={[{ top: "#8a5a6a", hair: "#2a1c12" }, { top: "#55707f" }]} treat="coffee" />
      <CafeTable x={13} z={-3} ry={-0.3} seats={[{ top: "#6b7f5a", hair: "#55402a", skin: "#d79b76" }]} treat="sweet" />
      {/* cluster B by the window side */}
      <CafeTable x={6} z={0.5} ry={-0.2} seats={[{ top: "#7a6f9a" }]} treat="coffee" />
      <CafeTable x={13} z={0.5} ry={0.25} seats={[{ top: "#b08a4a", hair: "#1c1209" }, { top: "#4a6b74", hair: "#3b2717" }]} treat="sweet" />
      {/* a patron queuing at the bar */}
      <NPC x={9} z={-8.2} ry={Math.PI} shirt="#55707f" pants="#2e333b" hair="#2a1c12" heroPos={game.pos} say="¡Un flat white, por favor!" />
      {/* shoppers strolling through the café */}
      <WalkingNPC a={[-2, -2]} b={[8, -5]} shirt="#7a6f9a" pants="#2e333b" hair="#2a1c12" />
      <WalkingNPC a={[14, -6]} b={[14, 0]} shirt="#6b7f5a" pants="#39414d" hair="#4a3020" speed={1.2} />

      {/* === CLOTHING (south room): women / kids / men sections === */}
      <FancyText position={[0, 6.7, 22]} rotateY={Math.PI} size={0.7} color={MS.green} flat>M&amp;S CLOTHING</FancyText>

      {/* MEN'S (west) — includes the suit shelves (the pick station) */}
      <FancyText position={[-13, 5.6, 6.6]} size={0.4} color={MS.green}>MENSWEAR</FancyText>
      <ClothingRail x={-13} z={9} colors={["#2a3550", "#39414d", "#4a4036", "#5a5a5a"]} />
      <ClothesTable x={-8} z={9.5} colors={["#39414d", "#6b7f74", "#4a4036"]} />
      {/* suit shelves = the suit-pick station */}
      <group position={[SUIT_RACK.x, 0, SUIT_RACK.z + 3]}>        <mesh position={[0, 2, 0]}><boxGeometry args={[4, 4, 1]} /><meshStandardMaterial color={MS.wood} roughness={0.6} /></mesh>
        <mesh position={[0, 3.6, 0.3]}><boxGeometry args={[4, 0.3, 0.5]} /><meshStandardMaterial color={MS.green} /></mesh>
        <Text position={[0, 3.6, 0.6]} fontSize={0.26} color={MS.cream}>SUITS</Text>
        {/* hung suits on the shelf */}
        {[-1.3, -0.45, 0.45, 1.3].map((o, j) => (
          <group key={o} position={[o, 1.7, 0.55]}>
            <mesh castShadow><boxGeometry args={[0.6, 2.2, 0.3]} /><meshStandardMaterial color={["#1d2230", "#43381f", "#6b5a7a", "#3a3f46"][j]!} roughness={0.75} /></mesh>
            <mesh position={[0, 1.2, 0.02]}><boxGeometry args={[0.1, 0.25, 0.1]} /><meshStandardMaterial color={MS.brass} metalness={0.7} /></mesh>
          </group>
        ))}
      </group>
      {/* a man browsing menswear */}
      <NPC x={12} z={15.5} ry={Math.PI} shirt="#6b7f74" pants="#39414d" hair="#2a1c12" heroPos={game.pos} say="Me lo estoy probando — ¡el azul marino se ve elegante!" />

      {/* WOMEN'S (centre) */}
      <FancyText position={[0, 5.6, 6.6]} size={0.4} color={MS.green}>WOMENSWEAR</FancyText>
      <ClothingRail x={0} z={9} colors={["#8a5a6a", "#b58aa0", "#55707f", "#c2a36a", "#7a6f9a"]} />
      <ClothesTable x={2.5} z={12} colors={["#b58aa0", "#8a5a6a", "#6b7f74"]} />
      {/* a woman shopper holding up a dress */}
      <NPC x={-2} z={12} ry={2.6} shirt="#b58aa0" pants="#8a5a6a" dress hair="#3b2717" heroPos={game.pos} say="¡Me encanta este vestido!" />

      {/* KIDS (east) */}
      <FancyText position={[12, 5.2, 6.6]} size={0.4} color={MS.green}>KIDSWEAR</FancyText>
      <ClothingRail x={9} z={9} kids colors={["#e4a03a", "#5aa0c8", "#d86a7a", "#6bbf8a"]} />
      <ClothesTable x={13} z={12} colors={["#5aa0c8", "#e4a03a", "#6bbf8a"]} />
      {/* a shopper browsing down the clothing aisle */}
      <WalkingNPC a={[5, 16]} b={[5, 9]} shirt="#8a5a6a" pants="#39414d" hair="#3b2717" speed={1.3} />

      {/* fitting room booth (decor — try it on) in the back-east corner */}
      <group position={[FITTING_ROOM.x, 0, FITTING_ROOM.z]}>
        <mesh position={[0, 3, -1.5]}><boxGeometry args={[4, 6, 0.3]} /><meshStandardMaterial color={MS.wallTrim} /></mesh>
        <mesh position={[2, 3, 0]}><boxGeometry args={[0.3, 6, 3]} /><meshStandardMaterial color={MS.wallTrim} /></mesh>
        <mesh position={[-2, 3, 0]}><boxGeometry args={[0.3, 6, 3]} /><meshStandardMaterial color={MS.wallTrim} /></mesh>
        <mesh position={[0, 3, 1.4]}><boxGeometry args={[3.8, 6, 0.1]} /><meshStandardMaterial color={MS.green} roughness={0.9} /></mesh>
        <mesh position={[0, 3, -1.3]}><boxGeometry args={[1.6, 3.2, 0.05]} /><meshStandardMaterial color="#aeb8c8" metalness={0.8} roughness={0.1} /></mesh>
        <Text position={[0, 5.4, 1.5]} fontSize={0.36} color={MS.cream}>FITTING ROOMS</Text>
      </group>

      {/* exit cue toward the shopfront doors */}
      <FancyText position={[EXIT_DOOR.x, 4.4, EXIT_DOOR.z + 1.4]} size={0.5} color={MS.green}>↓ WAY OUT</FancyText>
    </group>
  );
}

export function World({ game, input, onReady }: { game: GameState; input: { current: Input }; onReady: () => void }) {
  const hero = useRef<THREE.Group>(null);
  const speed = useRef(0);
  const { camera } = useThree();
  const ready = useRef(false);
  const camPos = useRef(new THREE.Vector3(6, 4.2, -81));
  useFrame((_, d) => {
    const dt = Math.min(d, 0.05);
    step(game, input.current, dt);
    speed.current = game.speed;
    const hy = heightAt(game.pos.x, game.pos.z); // ramp/stairs lift
    if (hero.current) {
      hero.current.position.set(game.pos.x, hy, game.pos.z);
      hero.current.rotation.y = game.heading;
    }
    const want = new THREE.Vector3(game.pos.x - Math.sin(game.heading) * 7, 4.2 + hy, game.pos.z - Math.cos(game.heading) * 7);
    camPos.current.lerp(want, 1 - Math.exp(-4 * dt));
    camera.position.copy(camPos.current);
    camera.lookAt(game.pos.x, 1.8 + hy, game.pos.z);
    if (!ready.current) { ready.current = true; onReady(); }
  });
  const suited = game.got.suit;
  const inside = game.stage === "inside";
  return (
    <>
      {inside ? (
        <>
          {/* Warm interior lighting */}
          <color attach="background" args={["#241c1a"]} />
          <ambientLight intensity={0.7} color="#fff1dc" />
          <directionalLight position={[0, 20, 0]} intensity={1.1} color="#fff0d8" castShadow shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} />
          <pointLight position={[-10, 6, -8]} intensity={0.6} color="#ffdca8" distance={30} decay={1.5} />
          <pointLight position={[10, 6, 14]} intensity={0.6} color="#ffe6c0" distance={30} decay={1.5} />
          <ShopInterior game={game} />
        </>
      ) : (
        <>
          <color attach="background" args={["#161320"]} />
          <fog attach="fog" args={["#1e1a28", 34, 140]} />
          <hemisphereLight args={["#6a5f70", "#1a1620", 0.22]} />
          <directionalLight position={[-40, 50, 30]} intensity={0.35} color="#9fb0d8" castShadow shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} />
          {/* low ambient — the light reads as coming from the lamps & Christmas glow */}
          <pointLight position={[4, 10, -12]} intensity={1.1} color="#ffcf7a" distance={60} decay={1.5} />
          <pointLight position={[4, 10, 20]} intensity={0.9} color="#ffd89a" distance={70} decay={1.5} />
          <pointLight position={[82, 10, 40]} intensity={0.8} color="#ffdca8" distance={70} decay={1.6} />
          <Environment>
            <Lightformer intensity={1.5} color="#ffe2bd" position={[0, 5, 0]} scale={[10, 10, 1]} />
            <Lightformer intensity={0.8} color="#8fa0d0" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
          </Environment>
          <City game={game} />
          {/* Patri waiting in her dark green dress at the theatre door, facing the approach (+z) */}
          <group position={[THEATRE.x, 0, THEATRE.z]} rotation-y={0}>
            <Person shirt="#0f4d2e" pants="#0f4d2e" dress hair="#5a3420" />
          </group>
          {game.stage === "shopping" && <Marker x={MS_DOOR.x} z={MS_DOOR.z} color="#ffd23f" />}
          {game.stage === "run" && <Marker x={THEATRE.x} z={THEATRE.z} color="#ff4fa0" />}
        </>
      )}
      <Person groupRef={hero} speedRef={speed} shirt={suited ? "#1d2230" : "#d9534a"} pants={suited ? "#1d2230" : "#3b5b8c"} />
      {inside && !game.got.cookies && <Marker x={BAKERY_SHELF.x} z={BAKERY_SHELF.z} color="#ffd23f" />}
      {inside && game.got.cookies && !game.got.coffee && <Marker x={COFFEE_BAR.x} z={COFFEE_BAR.z} color="#ffd23f" />}
      {inside && game.got.cookies && game.got.coffee && !game.got.suit && <Marker x={SUIT_RACK.x} z={SUIT_RACK.z} color="#ffd23f" />}
      {inside && game.got.cookies && game.got.coffee && game.got.suit && <Marker x={EXIT_DOOR.x} z={EXIT_DOOR.z} color="#ff4fa0" />}
    </>
  );
}
