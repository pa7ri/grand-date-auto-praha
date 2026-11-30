// Dev-only visual map editor. Press "M" in-game to toggle.
// Top-down view: walkable ZONES (green), buildings/solids (red), anchors (yellow),
// special named buildings (blue), tram endpoints (cyan). Drag to move, wheel to
// resize a building. "Save" writes src/game/map.json via the dev server, so edits
// persist and apply on reload (and are in the repo).
import { useEffect, useRef, useState } from "react";
import {
  ZONES, TRAM_LINES, ISLAND, BLOCKS, ROADS, RIVERS, RAMPS, PROPS, SHOPS, STALLS, RINKS, STORMS, CASTLE, CHARLES_BRIDGE, FARBANK, type Block, type Zone, type Road, type River, type Ramp, type Prop, type Shop, type Stall, type Rink, type Storm, type FarB, type TramLine,
  STATUE, START, MUSEUM, MS_SHOP, MS_DOOR, JUNCTION, STORM, ROUNDABOUT, BRIDGE, THEATRE,
  type Vec,
} from "./logic";
import { SPECIAL_BUILDINGS, type Special } from "./Scene";

const ANCHOR_DEFS: { name: string; pos: Vec }[] = [
  { name: "STATUE", pos: STATUE }, { name: "START", pos: START }, { name: "MUSEUM", pos: MUSEUM },
  { name: "MS_SHOP", pos: MS_SHOP }, { name: "MS_DOOR", pos: MS_DOOR }, { name: "JUNCTION", pos: JUNCTION },
  { name: "STORM", pos: STORM }, { name: "ROUNDABOUT", pos: ROUNDABOUT }, { name: "BRIDGE", pos: BRIDGE },
  { name: "THEATRE", pos: THEATRE },
];

const BOUNDS = { minX: -420, maxX: 460, minZ: -340, maxZ: 320 };
const PAD = 10;
const W = 880, H = 660; // world-canvas size (SVG user units); viewBox pans/zooms within it

// move a zone rect so (cx,cz) becomes its centre, keeping its size
function moveZone(r: Zone, cx: number, cz: number): Zone {
  const w = r.x1 - r.x0, d = r.z1 - r.z0;
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
}

type DragTarget =
  | { kind: "anchor"; name: string }
  | { kind: "special"; i: number }
  | { kind: "block"; i: number }
  | { kind: "road"; i: number }
  | { kind: "zone"; i: number }
  | { kind: "zoneCorner"; i: number }
  | { kind: "island" }
  | { kind: "islandEdge" }
  | { kind: "prop"; i: number }
  | { kind: "tramPt"; li: number; pi: number }
  | { kind: "river"; i: number }
  | { kind: "riverCorner"; i: number }
  | { kind: "roadSize"; i: number }
  | { kind: "ramp"; i: number }
  | { kind: "rampSize"; i: number }
  | { kind: "shop"; i: number }
  | { kind: "stall"; i: number }
  | { kind: "rink"; i: number }
  | { kind: "storm"; i: number }
  | { kind: "stormCorner"; i: number }
  | { kind: "castle" }
  | { kind: "cbridge" }
  | { kind: "farb"; i: number }
  | null;

export default function MapEditor() {
  const [open, setOpen] = useState(false);
  const [anchors, setAnchors] = useState<Record<string, Vec>>(
    () => Object.fromEntries(ANCHOR_DEFS.map((a) => [a.name, { ...a.pos }])),
  );
  const [specials, setSpecials] = useState<Special[]>(() => SPECIAL_BUILDINGS.map((s) => ({ ...s })));
  const [blocks, setBlocks] = useState<Block[]>(() => BLOCKS.map((b) => ({ ...b })));
  const [tramLines, setTramLines] = useState<TramLine[]>(() => TRAM_LINES.map((l) => ({ ...l, pts: l.pts.map((p) => ({ ...p })) })));
  const [selLine, setSelLine] = useState<number | null>(null);
  const [island, setIsland] = useState({ ...ISLAND });
  const [zones, setZones] = useState<Zone[]>(() => ZONES.map((z) => ({ ...z })));
  const [roads, setRoads] = useState<Road[]>(() => ROADS.map((r) => ({ ...r })));
  const [rivers, setRivers] = useState<River[]>(() => RIVERS.map((r) => ({ ...r })));
  const [ramps, setRamps] = useState<Ramp[]>(() => RAMPS.map((r) => ({ ...r })));
  const [shops, setShops] = useState<Shop[]>(() => SHOPS.map((s) => ({ ...s })));
  const [selShop, setSelShop] = useState<number | null>(null);
  const [stalls, setStalls] = useState<Stall[]>(() => STALLS.map((s) => ({ ...s })));
  const [selStall, setSelStall] = useState<number | null>(null);
  const [rinks, setRinks] = useState<Rink[]>(() => RINKS.map((r) => ({ ...r })));
  const [storms, setStorms] = useState<Storm[]>(() => STORMS.map((r) => ({ ...r })));
  const [castle, setCastle] = useState({ ...CASTLE });
  const [cbridge, setCbridge] = useState({ ...CHARLES_BRIDGE });
  const [farbank, setFarbank] = useState<FarB[]>(() => FARBANK.map((b) => ({ ...b })));
  const [selFarb, setSelFarb] = useState<number | null>(null);
  const [selRink, setSelRink] = useState<number | null>(null);
  const [props, setProps] = useState<Prop[]>(() => PROPS.map((p) => ({ ...p })));
  const [sel, setSel] = useState<number | null>(null);
  const [selBlock, setSelBlock] = useState<number | null>(null);
  const [selProp, setSelProp] = useState<number | null>(null);
  const [selRoad, setSelRoad] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [mapJSON, setMapJSON] = useState("");
  const [view, setView] = useState({ zoom: 1, px: 0, py: 0 }); // viewBox pan/zoom
  const drag = useRef<DragTarget>(null);
  const pan = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "m" && !e.repeat && (e.target as HTMLElement)?.tagName !== "TEXTAREA" && (e.target as HTMLElement)?.tagName !== "INPUT") setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sx = (x: number) => ((x - (BOUNDS.minX - PAD)) / (BOUNDS.maxX - BOUNDS.minX + PAD * 2)) * W;
  const sz = (z: number) => ((z - (BOUNDS.minZ - PAD)) / (BOUNDS.maxZ - BOUNDS.minZ + PAD * 2)) * H;
  const rpx = (r: number) => sx(r) - sx(0);
  // screen px -> world units, accounting for the SVG viewBox (pan/zoom), no fragile CTM calls
  const toWorld = (clientX: number, clientY: number): Vec => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const r = svg.getBoundingClientRect();
    const vbW = W / view.zoom, vbH = H / view.zoom;
    const ux = view.px + ((clientX - r.left) / r.width) * vbW;  // SVG user x
    const uy = view.py + ((clientY - r.top) / r.height) * vbH;  // SVG user y
    const x = (ux / W) * (BOUNDS.maxX - BOUNDS.minX + PAD * 2) + (BOUNDS.minX - PAD);
    const z = (uy / H) * (BOUNDS.maxZ - BOUNDS.minZ + PAD * 2) + (BOUNDS.minZ - PAD);
    return { x: Math.round(x), z: Math.round(z) };
  };

  const onMove = (e: React.PointerEvent) => {
    if (pan.current) {
      const svg = svgRef.current;
      const r = svg?.getBoundingClientRect();
      if (!r || !r.width || !r.height) return;
      const dx = ((e.clientX - pan.current.x) / r.width) * (W / view.zoom);
      const dy = ((e.clientY - pan.current.y) / r.height) * (H / view.zoom);
      setView((v) => ({ ...v, px: pan.current!.px - dx, py: pan.current!.py - dy }));
      return;
    }
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const { x, z } = toWorld(e.clientX, e.clientY);
    if (d.kind === "anchor") setAnchors((a) => ({ ...a, [d.name]: { x, z } }));
    else if (d.kind === "special") setSpecials((ss) => ss.map((s, i) => (i === d.i ? { ...s, x, z } : s)));
    else if (d.kind === "block") setBlocks((bs) => bs.map((b, i) => (i === d.i ? { ...b, x, z } : b)));
    else if (d.kind === "road") setRoads((rs) => rs.map((r, i) => (i === d.i ? { ...r, x, z } : r)));
    else if (d.kind === "island") setIsland((is) => ({ ...is, x, z }));
    else if (d.kind === "islandEdge") setIsland((is) => ({ ...is, r: Math.max(3, Math.round(Math.hypot(x - is.x, z - is.z))) }));
    else if (d.kind === "zone") setZones((zs) => zs.map((r, i) => (i === d.i ? moveZone(r, x, z) : r)));
    else if (d.kind === "zoneCorner") setZones((zs) => zs.map((r, i) => (i === d.i ? { ...r, x1: Math.max(r.x0 + 2, x), z1: Math.max(r.z0 + 2, z) } : r)));
    else if (d.kind === "prop") setProps((ps) => ps.map((p, i) => (i === d.i ? { ...p, x, z } : p)));
    else if (d.kind === "tramPt") setTramLines((ls) => ls.map((l, li) => (li === d.li ? { ...l, pts: l.pts.map((p, pi) => (pi === d.pi ? { x, z } : p)) } : l)));
    else if (d.kind === "river") setRivers((rs) => rs.map((r, i) => (i === d.i ? { ...r, x, z } : r)));
    else if (d.kind === "riverCorner") setRivers((rs) => rs.map((r, i) => (i === d.i ? { ...r, w: Math.max(10, (x - r.x) * 2), d: Math.max(10, (z - r.z) * 2) } : r)));
    else if (d.kind === "roadSize") setRoads((rs) => rs.map((r, i) => (i === d.i ? { ...r, w: Math.max(2, (x - r.x) * 2), d: Math.max(2, (z - r.z) * 2) } : r)));
    else if (d.kind === "ramp") setRamps((rs) => rs.map((r, i) => { if (i !== d.i) return r; const cx = (r.x0 + r.x1) / 2, cz = (r.zLow + r.zHigh) / 2, dx = x - cx, dz = z - cz; return { ...r, x0: r.x0 + dx, x1: r.x1 + dx, zLow: r.zLow + dz, zHigh: r.zHigh + dz }; }));
    else if (d.kind === "rampSize") setRamps((rs) => rs.map((r, i) => (i === d.i ? { ...r, x1: Math.max(r.x0 + 2, x), zHigh: z } : r)));
    else if (d.kind === "shop") setShops((ss) => ss.map((s, i) => (i === d.i ? { ...s, x, z } : s)));
    else if (d.kind === "stall") setStalls((ss) => ss.map((s, i) => (i === d.i ? { ...s, x, z } : s)));
    else if (d.kind === "rink") setRinks((rs) => rs.map((r, i) => (i === d.i ? { ...r, x, z } : r)));
    else if (d.kind === "storm") setStorms((ss) => ss.map((r, i) => (i === d.i ? moveZone(r, x, z) : r)));
    else if (d.kind === "stormCorner") setStorms((ss) => ss.map((r, i) => (i === d.i ? { ...r, x1: Math.max(r.x0 + 2, x), z1: Math.max(r.z0 + 2, z) } : r)));
    else if (d.kind === "castle") setCastle({ x, z });
    else if (d.kind === "cbridge") setCbridge({ x, z });
    else if (d.kind === "farb") setFarbank((bs) => bs.map((b, i) => (i === d.i ? { ...b, x, z } : b)));
  };

  const resizeSpecial = (i: number, dw: number) =>
    setSpecials((ss) => ss.map((s, k) => (k === i ? { ...s, w: Math.max(6, (s.w ?? 12) + dw), d: Math.max(6, (s.d ?? 11) + dw) } : s)));
  const resizeBlock = (i: number, dw: number) =>
    setBlocks((bs) => bs.map((b, k) => (k === i ? { ...b, w: Math.max(4, b.w + dw), d: Math.max(4, b.d + dw) } : b)));

  const save = async () => {
    const payload = { anchors, tramLines, island, zones, roads, rivers, ramps, props, shops, stalls, rinks, storms, castle, charlesBridge: cbridge, farbank, specials, blocks };
    const json = JSON.stringify(payload, null, 2);
    setMapJSON(json); // always keep a copy for copy/download fallback
    try {
      const res = await fetch("/__savemap", { method: "POST", body: json });
      setStatus(res.ok ? "saved ✓ (reload to apply)" : "dev save failed — use Copy/Download below");
    } catch { setStatus("no dev server — use Copy/Download below"); }
  };
  const download = () => {
    const payload = { anchors, tramLines, island, zones, roads, rivers, ramps, props, shops, stalls, rinks, storms, castle, charlesBridge: cbridge, farbank, specials, blocks };
    const json = JSON.stringify(payload, null, 2);
    setMapJSON(json);
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "map.json"; a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!open) {
    return (
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/50 px-2 py-0.5 text-[10px] text-white/70">
        press <b>M</b> for map editor
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-black/70 p-3" onPointerUp={() => { drag.current = null; pan.current = null; }} onPointerMove={onMove}>
      <div className="flex max-h-full gap-3 overflow-auto rounded-lg bg-[#1b2230] p-3 text-white">
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <b className="text-sm">Map editor — drag to move · wheel on empty = zoom · drag empty = pan</b>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-emerald-300">{status}</span>
              <button className="rounded bg-teal-700 px-2 py-0.5 text-xs" onClick={() => setZones((z) => [...z, { x0: 0, x1: 20, z0: 0, z1: 20 }])}>+ zone</button>
              <button className="rounded bg-indigo-400 px-2 py-0.5 text-xs text-black" onClick={() => setStorms((s) => [...s, { x0: -40, x1: -10, z0: 50, z1: 68 }])}>+ storm</button>
              <button className="rounded bg-slate-500 px-2 py-0.5 text-xs" onClick={() => { setFarbank((b) => [...b, { x: 492, z: 0, w: 9, h: 12 }]); setSelFarb(farbank.length); }}>+ far bldg</button>
              <button className="rounded bg-cyan-700 px-2 py-0.5 text-xs" onClick={() => { setTramLines((ls) => [...ls, { num: 10 + ls.length, color: "#c2302a", speed: 9, pts: [{ x: -40, z: 70 }, { x: 40, z: 70 }] }]); setSelLine(tramLines.length); }}>+ tram line</button>
              <button className="rounded bg-blue-700 px-2 py-0.5 text-xs" onClick={() => setRivers((rs) => [...rs, { x: 0, z: 0, w: 60, d: 120 }])}>+ river</button>
              <button className="rounded bg-slate-600 px-2 py-0.5 text-xs" onClick={() => setRoads((rs) => [...rs, { x: 0, z: 0, w: 40, d: 8, kind: "road" }])}>+ road</button>
              <button className="rounded bg-stone-500 px-2 py-0.5 text-xs" onClick={() => setRoads((rs) => [...rs, { x: 0, z: 0, w: 40, d: 4, kind: "pavement" }])}>+ sidewalk</button>
              <button className="rounded bg-orange-600 px-2 py-0.5 text-xs" onClick={() => setRamps((rs) => [...rs, { x0: -6, x1: 6, zLow: 10, zHigh: 2, top: 1.6 }])}>+ ramp</button>
              <button className="rounded bg-green-700 px-2 py-0.5 text-xs" onClick={() => { setProps((p) => [...p, { type: "tree", x: 150, z: 60 }]); setSelProp(props.length); }}>+ tree</button>
              <button className="rounded bg-amber-700 px-2 py-0.5 text-xs" onClick={() => { setProps((p) => [...p, { type: "bench", x: 150, z: 60, ry: 0 }]); setSelProp(props.length); }}>+ bench</button>
              <button className="rounded bg-yellow-600 px-2 py-0.5 text-xs" onClick={() => { setProps((p) => [...p, { type: "lamp", x: 10, z: 10 }]); setSelProp(props.length); }}>+ lamp</button>
              <button className="rounded bg-rose-700 px-2 py-0.5 text-xs" onClick={() => { setShops((ss) => [...ss, { x: 10, z: 10, ry: 0, label: "SHOP", color: "#b4302a" }]); setSelShop(shops.length); }}>+ shop</button>
              <button className="rounded bg-green-800 px-2 py-0.5 text-xs" onClick={() => { setStalls((ss) => [...ss, { x: 4, z: 10, ry: 0, goods: "pastry", sign: "STÁNEK", say: "Veselé Vánoce!", canopy: "#b4302a", vendor: "#5a3d6a" }]); setSelStall(stalls.length); }}>+ stall</button>
              <button className="rounded bg-cyan-800 px-2 py-0.5 text-xs" onClick={() => { setRinks((rs) => [...rs, { x: 0, z: 10 }]); setSelRink(rinks.length); }}>+ rink</button>
              {selProp !== null && <button className="rounded bg-red-600 px-2 py-0.5 text-xs" onClick={() => { setProps((p) => p.filter((_, i) => i !== selProp)); setSelProp(null); }}>del prop</button>}
              <button className="rounded bg-orange-700 px-2 py-0.5 text-xs" title="Restore walkable zones + tram to a known-good layout"
                onClick={() => {
                  setZones([
                    { x0: -14, x1: 22, z0: -94, z1: 66 },
                    { x0: -14, x1: 156, z0: 54, z1: 66 },
                    { x0: -82, x1: 2, z0: 54, z1: 66 },
                    { x0: 132, x1: 156, z0: 38, z1: 66 },
                  ]);
                  setTramLines([{ num: 22, color: "#c2302a", speed: 9, pts: [{ x: 20, z: 52 }, { x: 146, z: 52 }] }]);
                  setAnchors((a) => ({ ...a, ROUNDABOUT: { x: 78, z: 60 }, THEATRE: { x: 144, z: 46 }, STORM: { x: -72, z: 60 } }));
                  setStatus("zones/tram reset — press Save");
                }}>Reset zones</button>
              <button className="rounded bg-white/15 px-2 py-0.5 text-xs" onClick={() => setView((v) => ({ ...v, zoom: Math.min(4, v.zoom * 1.2) }))}>zoom +</button>
              <button className="rounded bg-white/15 px-2 py-0.5 text-xs" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.35, v.zoom / 1.2) }))}>zoom −</button>
              <button className="rounded bg-white/15 px-2 py-0.5 text-xs" onClick={() => setView({ zoom: 1, px: 0, py: 0 })}>fit</button>
              <button className="rounded bg-emerald-600 px-3 py-0.5 text-xs font-bold" onClick={save}>Save</button>
              <button className="rounded bg-sky-700 px-2 py-0.5 text-xs" onClick={() => { const p = { anchors, tramLines, island, zones, roads, rivers, ramps, props, shops, stalls, rinks, storms, castle, charlesBridge: cbridge, farbank, specials, blocks }; const j = JSON.stringify(p, null, 2); setMapJSON(j); navigator.clipboard?.writeText(j); setStatus("copied JSON ✓"); }}>Copy</button>
              <button className="rounded bg-sky-700 px-2 py-0.5 text-xs" onClick={download}>Download</button>
              <button className="rounded bg-white/15 px-2 py-0.5 text-xs" onClick={() => setOpen(false)}>close (M)</button>
            </div>
          </div>
          <svg ref={svgRef} width={620} height={464}
            viewBox={`${Number.isFinite(view.px) ? view.px : 0} ${Number.isFinite(view.py) ? view.py : 0} ${W / view.zoom} ${H / view.zoom}`}
            className="rounded bg-[#0e1420] touch-none"
            onPointerDown={(e) => { pan.current = { x: e.clientX, y: e.clientY, px: view.px, py: view.py }; }}
            onWheel={(e) => {
              const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
              setView((v) => ({ ...v, zoom: Math.max(0.35, Math.min(4, v.zoom * factor)) }));
            }}>
            {/* walkable zones — drag body to move, drag the square handle to resize */}
            {zones.map((r, i) => (
              <g key={i}>
                <rect x={sx(r.x0)} y={sz(r.z0)} width={sx(r.x1) - sx(r.x0)} height={sz(r.z1) - sz(r.z0)}
                  fill="#2e6d5b44" stroke="#4fd6a8" strokeWidth={1} className="cursor-move"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "zone", i }; }} />
                <rect x={sx(r.x1) - 4} y={sz(r.z1) - 4} width={8} height={8} fill="#4fd6a8" className="cursor-nwse-resize"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "zoneCorner", i }; }} />
                <text x={sx(r.x0) + 2} y={sz(r.z0) + 10} fontSize={11} fill="#ff6a6a" className="cursor-pointer"
                  onPointerDown={(e) => { e.stopPropagation(); setZones((zs) => zs.filter((_, k) => k !== i)); }}>✕</text>
              </g>
            ))}
            {/* storm "don't go this way" zones — drag body, corner to resize, ✕ to delete */}
            {storms.map((r, i) => (
              <g key={i}>
                <rect x={sx(r.x0)} y={sz(r.z0)} width={sx(r.x1) - sx(r.x0)} height={sz(r.z1) - sz(r.z0)}
                  fill="#aec6e855" stroke="#cfe0f5" strokeWidth={1} strokeDasharray="3 2" className="cursor-move"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "storm", i }; }} />
                <rect x={sx(r.x1) - 4} y={sz(r.z1) - 4} width={8} height={8} fill="#cfe0f5" className="cursor-nwse-resize"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "stormCorner", i }; }} />
                <text x={sx(r.x0) + 2} y={sz(r.z0) + 10} fontSize={11} fill="#ff6a6a" className="cursor-pointer"
                  onPointerDown={(e) => { e.stopPropagation(); setStorms((ss) => ss.filter((_, k) => k !== i)); }}>✕</text>
                <text x={(sx(r.x0) + sx(r.x1)) / 2} y={(sz(r.z0) + sz(r.z1)) / 2} fontSize={8} fill="#cfe0f5" textAnchor="middle">❄ storm</text>
              </g>
            ))}
            {/* rivers — drag body, drag corner handle to resize */}
            {rivers.map((r, i) => (
              <g key={i}>
                <rect x={sx(r.x - r.w / 2)} y={sz(r.z - r.d / 2)} width={rpx(r.w)} height={rpx(r.d)}
                  fill="#3a6a9e66" stroke="#5aa0d6" strokeWidth={1} className="cursor-grab"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "river", i }; }} />
                <rect x={sx(r.x + r.w / 2) - 4} y={sz(r.z + r.d / 2) - 4} width={8} height={8} fill="#5aa0d6" className="cursor-nwse-resize"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "riverCorner", i }; }} />
              </g>
            ))}
            {/* road / pavement strips — drag body, drag corner to resize */}
            {roads.map((r, i) => (
              <g key={i}>
                <rect x={sx(r.x - r.w / 2)} y={sz(r.z - r.d / 2)} width={rpx(r.w)} height={rpx(r.d)}
                  fill={r.kind === "pavement" ? "#c7c0b055" : "#55606a88"} stroke={selRoad === i ? "#ffd23f" : "#9aa6b0"} strokeWidth={selRoad === i ? 1.3 : 0.5} className="cursor-grab"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "road", i }; setSelRoad(i); }} />
                <rect x={sx(r.x + r.w / 2) - 4} y={sz(r.z + r.d / 2) - 4} width={8} height={8} fill="#9aa6b0" className="cursor-nwse-resize"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "roadSize", i }; }} />
              </g>
            ))}
            {/* ramps (walkable stairs) — drag body, drag handle to resize */}
            {ramps.map((r, i) => (
              <g key={i}>
                <rect x={sx(r.x0)} y={sz(Math.min(r.zLow, r.zHigh))} width={sx(r.x1) - sx(r.x0)} height={Math.abs(sz(r.zHigh) - sz(r.zLow))}
                  fill="#c88a4a55" stroke="#e4a860" strokeWidth={1} className="cursor-grab"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "ramp", i }; }} />
                <rect x={sx(r.x1) - 4} y={sz(r.zHigh) - 4} width={8} height={8} fill="#e4a860" className="cursor-nwse-resize"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "rampSize", i }; }} />
                <text x={sx(r.x0) + 2} y={sz(Math.min(r.zLow, r.zHigh)) + 10} fontSize={8} fill="#e4a860">ramp↑{r.top}</text>
              </g>
            ))}
            {/* regular buildings — draggable, wheel to resize */}
            {blocks.map((b, i) => (
              <g key={i} transform={`translate(${sx(b.x)},${sz(b.z)})`} className="cursor-grab"
                onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "block", i }; setSelBlock(i); setSel(null); }}
                onWheel={(e) => { e.stopPropagation(); resizeBlock(i, e.deltaY < 0 ? 1 : -1); }}>
                <rect x={-rpx(b.w / 2)} y={-rpx(b.d / 2)} width={rpx(b.w)} height={rpx(b.d)}
                  fill={selBlock === i ? "#ffb02a55" : "#ff6a6a33"} stroke={selBlock === i ? "#ffd23f" : "#ff8a8a"} strokeWidth={selBlock === i ? 1.3 : 0.5} />
              </g>
            ))}
            {/* river island (drag centre to move, drag edge handle or wheel to resize) */}
            <circle cx={sx(island.x)} cy={sz(island.z)} r={Math.max(3, rpx(island.r))}
              fill="#6fb06f55" stroke="#8ed68e" strokeWidth={1} className="cursor-grab"
              onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "island" }; }}
              onWheel={(e) => { e.stopPropagation(); setIsland((is) => ({ ...is, r: Math.max(4, is.r + (e.deltaY < 0 ? 1 : -1)) })); }} />
            <circle cx={sx(island.x + island.r)} cy={sz(island.z)} r={4} fill="#8ed68e" className="cursor-ew-resize"
              onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "islandEdge" }; }} />
            <text x={sx(island.x)} y={sz(island.z) - rpx(island.r) - 3} fontSize={8} fill="#8ed68e" textAnchor="middle">island</text>
            {/* placed props: trees (green dots) + benches (brown squares) — drag; click selects to delete */}
            {props.map((p, i) => p.type === "tree" ? (
              <circle key={i} cx={sx(p.x)} cy={sz(p.z)} r={4} fill="#3fae5a" stroke={selProp === i ? "#fff" : "#1c5a2c"} strokeWidth={selProp === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "prop", i }; setSelProp(i); }} />
            ) : p.type === "lamp" ? (
              <circle key={i} cx={sx(p.x)} cy={sz(p.z)} r={3} fill="#ffe08a" stroke={selProp === i ? "#fff" : "#9a7a2a"} strokeWidth={selProp === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "prop", i }; setSelProp(i); }} />
            ) : (
              <rect key={i} x={sx(p.x) - 4} y={sz(p.z) - 3} width={8} height={6} fill="#9a6a3a" stroke={selProp === i ? "#fff" : "#4a3222"} strokeWidth={selProp === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "prop", i }; setSelProp(i); }} />
            ))}
            {/* shopfronts — drag to move; attach to a building from the panel */}
            {shops.map((s, i) => (
              <rect key={i} x={sx(s.x) - 5} y={sz(s.z) - 5} width={10} height={10} transform={`rotate(45 ${sx(s.x)} ${sz(s.z)})`}
                fill={s.color} stroke={selShop === i ? "#fff" : "#000"} strokeWidth={selShop === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "shop", i }; setSelShop(i); }} />
            ))}
            {/* market stalls — drag to move; edit goods/sign in the panel */}
            {stalls.map((s, i) => (
              <rect key={i} x={sx(s.x) - 5} y={sz(s.z) - 5} width={10} height={10}
                fill={s.canopy} stroke={selStall === i ? "#fff" : "#1c2a1c"} strokeWidth={selStall === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "stall", i }; setSelStall(i); }} />
            ))}
            {/* ice rinks (with penguin) — drag to move */}
            {rinks.map((r, i) => (
              <ellipse key={i} cx={sx(r.x)} cy={sz(r.z)} rx={rpx(10)} ry={rpx(7)}
                fill="#bfe8f055" stroke={selRink === i ? "#fff" : "#7fc6da"} strokeWidth={selRink === i ? 2 : 1}
                className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "rink", i }; setSelRink(i); }} />
            ))}
            {/* Prague Castle marker — drag to move */}
            <g transform={`translate(${sx(castle.x)},${sz(castle.z)})`} className="cursor-grab"
              onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "castle" }; }}>
              <rect x={-6} y={-6} width={12} height={12} transform="rotate(45)" fill="#b58adbaa" stroke="#000" strokeWidth={1} />
              <text x={9} y={3} fontSize={9} fill="#d8b4f5">castle</text>
            </g>
            {/* Charles Bridge marker — drag to move (separate from castle) */}
            <g transform={`translate(${sx(cbridge.x)},${sz(cbridge.z)})`} className="cursor-grab"
              onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "cbridge" }; }}>
              <rect x={-6} y={-3} width={12} height={6} fill="#c7b79aaa" stroke="#000" strokeWidth={1} />
              <text x={9} y={3} fontSize={9} fill="#d8c6a2">bridge</text>
            </g>
            {/* far-bank buildings — drag to move, wheel to change height */}
            {farbank.map((b, i) => (
              <rect key={i} x={sx(b.x) - rpx(b.w / 2)} y={sz(b.z) - rpx(b.w / 2)} width={rpx(b.w)} height={rpx(b.w)}
                fill={b.church ? "#9a8f74aa" : "#8fa0b8aa"} stroke={selFarb === i ? "#fff" : "#000"} strokeWidth={selFarb === i ? 2 : 0.5}
                className="cursor-grab"
                onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "farb", i }; setSelFarb(i); }}
                onWheel={(e) => { e.stopPropagation(); setFarbank((bs) => bs.map((bb, k) => (k === i ? { ...bb, h: Math.max(3, bb.h + (e.deltaY < 0 ? 2 : -2)) } : bb))); }} />
            ))}
            {/* tram lines — polyline + draggable waypoints */}
            {tramLines.map((l, li) => (
              <g key={li}>
                <polyline points={l.pts.map((p) => `${sx(p.x)},${sz(p.z)}`).join(" ")} fill="none"
                  stroke={selLine === li ? "#8ef0ff" : "#38d6e6"} strokeWidth={selLine === li ? 3 : 2} strokeDasharray="4 3" />
                {l.pts.map((p, pi) => (
                  <circle key={pi} cx={sx(p.x)} cy={sz(p.z)} r={5} fill="#38d6e6" stroke="#000" strokeWidth={1}
                    className="cursor-grab" onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "tramPt", li, pi }; setSelLine(li); }} />
                ))}
                <text x={sx(l.pts[0]!.x) + 7} y={sz(l.pts[0]!.z) - 6} fontSize={9} fill="#38d6e6">tram {l.num}</text>
              </g>
            ))}
            {/* special buildings */}
            {specials.map((s, i) => (
              <g key={i} transform={`translate(${sx(s.x)},${sz(s.z)})`} className="cursor-grab"
                onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "special", i }; setSel(i); }}
                onWheel={(e) => { e.stopPropagation(); resizeSpecial(i, e.deltaY < 0 ? 1 : -1); }}>
                <rect x={-rpx((s.w ?? 12) / 2)} y={-rpx((s.d ?? 11) / 2)} width={rpx(s.w ?? 12)} height={rpx(s.d ?? 11)}
                  fill={sel === i ? "#5aa0ff66" : "#5aa0ff33"} stroke="#8ec0ff" strokeWidth={sel === i ? 1.5 : 0.8} />
                <text x={rpx((s.w ?? 12) / 2) + 2} y={3} fontSize={8} fill="#8ec0ff">{s.name}</text>
              </g>
            ))}
            {/* anchors */}
            {ANCHOR_DEFS.map((a) => {
              const p = anchors[a.name]!;
              return (
                <g key={a.name} transform={`translate(${sx(p.x)},${sz(p.z)})`} className="cursor-grab"
                  onPointerDown={(e) => { e.stopPropagation(); drag.current = { kind: "anchor", name: a.name }; }}>
                  <circle r={5} fill="#ffd23f" stroke="#000" strokeWidth={1} />
                  <text x={7} y={3} fontSize={8} fill="#ffd23f">{a.name}</text>
                </g>
              );
            })}
          </svg>
          <p className="mt-1 text-[10px] text-white/50">
            green zones · red colliders · blue = named buildings (wheel resize) · cyan = tram route · yellow = anchors.
            {sel !== null && specials[sel] && <> · selected: {specials[sel]!.name}</>}
          </p>
          {mapJSON && (
            <div className="mt-1">
              <p className="text-[10px] text-amber-300">Dev-save unavailable? Copy this and paste it to me, or Download → replace src/game/map.json, then reload.</p>
              <textarea readOnly value={mapJSON} onFocus={(e) => e.currentTarget.select()}
                className="h-24 w-full rounded bg-[#0e1420] p-1 font-mono text-[9px] text-emerald-200" />
            </div>
          )}
        </div>

        {sel !== null && specials[sel] && (
          <div className="flex w-56 flex-col gap-2 text-xs">
            <b>Edit building</b>
            <label className="flex flex-col">name
              <input className="rounded bg-[#0e1420] p-1" value={specials[sel]!.name}
                onChange={(e) => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, name: e.target.value } : s)))} />
            </label>
            <label className="flex flex-col">banner
              <input className="rounded bg-[#0e1420] p-1" value={specials[sel]!.banner ?? ""}
                onChange={(e) => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, banner: e.target.value } : s)))} />
            </label>
            <label className="flex flex-col">type
              <select className="rounded bg-[#0e1420] p-1" value={specials[sel]!.kind ?? "classic"}
                onChange={(e) => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, kind: e.target.value as NonNullable<Special["kind"]> } : s)))}>
                <option value="classic">classic</option><option value="baroque">baroque dome</option>
                <option value="tower">tower + spire</option><option value="artnouveau">art nouveau</option>
                <option value="church">church (twin towers)</option>
              </select>
            </label>
            <label className="flex items-center justify-between">height
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={specials[sel]!.h ?? 24}
                onChange={(e) => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, h: Number(e.target.value) || s.h || 24 } : s)))} />
            </label>
            <input type="color" value={specials[sel]!.color ?? "#e8ddc8"}
              onChange={(e) => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, color: e.target.value } : s)))} />
            <div className="flex gap-2">
              <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => setSpecials((ss) => ss.map((s, i) => (i === sel ? { ...s, ry: ((s.ry ?? 0) + Math.PI / 2) % (Math.PI * 2) } : s)))}>rotate 90°</button>
              <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setSpecials((ss) => ss.filter((_, i) => i !== sel)); setSel(null); }}>delete</button>
            </div>
            <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => { setSpecials((ss) => [...ss, { name: "NEW BUILDING", x: 0, z: 0, w: 12, d: 11, h: 22, color: "#e8ddc8", style: "stone" }]); setSel(specials.length); }}>+ add building</button>
            <p className="text-[10px] text-white/40">Buildings carry their collider — moving one moves what blocks Marco. Save, then reload.</p>
          </div>
        )}

        {selBlock !== null && blocks[selBlock] && (
          <div className="flex w-48 flex-col gap-2 text-xs">
            <b>Regular building #{selBlock}</b>
            <label className="flex items-center justify-between">height
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={blocks[selBlock]!.h}
                onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, h: Number(e.target.value) || b.h } : b)))} />
            </label>
            <label className="flex items-center justify-between">width
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={blocks[selBlock]!.w}
                onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, w: Number(e.target.value) || b.w } : b)))} />
            </label>
            <label className="flex items-center justify-between">depth
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={blocks[selBlock]!.d}
                onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, d: Number(e.target.value) || b.d } : b)))} />
            </label>
            <label className="flex items-center justify-between">rotation°
              <input type="number" step={15} className="w-16 rounded bg-[#0e1420] p-1" value={Math.round(((blocks[selBlock]!.rot ?? 0) * 180) / Math.PI)}
                onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, rot: (Number(e.target.value) || 0) * Math.PI / 180 } : b)))} />
            </label>
            <label className="flex items-center justify-between">style
              <select className="rounded bg-[#0e1420] p-1" value={blocks[selBlock]!.style}
                onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, style: e.target.value } : b)))}>
                <option value="stucco">stucco</option><option value="brick">brick</option><option value="stone">stone</option>
              </select>
            </label>
            <input type="color" value={blocks[selBlock]!.color}
              onChange={(e) => setBlocks((bs) => bs.map((b, i) => (i === selBlock ? { ...b, color: e.target.value } : b)))} />
            <div className="flex gap-2">
              <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => { setBlocks((bs) => [...bs, { x: 0, z: 0, w: 11, d: 11, h: 20, color: "#e8ddc8", style: "stucco" }]); setSelBlock(blocks.length); }}>+ add</button>
              <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setBlocks((bs) => bs.filter((_, i) => i !== selBlock)); setSelBlock(null); }}>delete</button>
            </div>
            <p className="text-[10px] text-white/40">Wheel over a building to resize. Save, then reload.</p>
          </div>
        )}

        {selLine !== null && tramLines[selLine] && (
          <div className="flex w-48 flex-col gap-2 text-xs">
            <b>Tram line #{selLine}</b>
            <label className="flex items-center justify-between">number
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={tramLines[selLine]!.num}
                onChange={(e) => setTramLines((ls) => ls.map((l, i) => (i === selLine ? { ...l, num: Number(e.target.value) || 0 } : l)))} />
            </label>
            <label className="flex items-center justify-between">speed
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={tramLines[selLine]!.speed}
                onChange={(e) => setTramLines((ls) => ls.map((l, i) => (i === selLine ? { ...l, speed: Number(e.target.value) || 1 } : l)))} />
            </label>
            <input type="color" value={tramLines[selLine]!.color}
              onChange={(e) => setTramLines((ls) => ls.map((l, i) => (i === selLine ? { ...l, color: e.target.value } : l)))} />
            <p className="text-[10px] text-white/50">{tramLines[selLine]!.pts.length} stops — drag the cyan dots. Add a stop to make it turn.</p>
            <div className="flex gap-2">
              <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => setTramLines((ls) => ls.map((l, i) => { if (i !== selLine) return l; const last = l.pts[l.pts.length - 1]!; return { ...l, pts: [...l.pts, { x: last.x + 20, z: last.z }] }; }))}>+ stop</button>
              <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setTramLines((ls) => ls.filter((_, i) => i !== selLine)); setSelLine(null); }}>delete</button>
            </div>
          </div>
        )}

        {selRoad !== null && roads[selRoad] && (
          <div className="flex w-48 flex-col gap-2 text-xs">
            <b>{roads[selRoad]!.kind === "pavement" ? "Sidewalk" : "Road"} #{selRoad}</b>
            <label className="flex items-center justify-between">corner radius
              <input type="number" step={0.2} min={0} className="w-16 rounded bg-[#0e1420] p-1" value={roads[selRoad]!.cr ?? 1.2}
                onChange={(e) => setRoads((rs) => rs.map((r, i) => (i === selRoad ? { ...r, cr: Math.max(0, Number(e.target.value) || 0) } : r)))} />
            </label>
            <label className="flex items-center justify-between">kind
              <select className="rounded bg-[#0e1420] p-1" value={roads[selRoad]!.kind}
                onChange={(e) => setRoads((rs) => rs.map((r, i) => (i === selRoad ? { ...r, kind: e.target.value as Road["kind"] } : r)))}>
                <option value="road">road</option><option value="pavement">sidewalk</option>
              </select>
            </label>
            <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setRoads((rs) => rs.filter((_, i) => i !== selRoad)); setSelRoad(null); }}>delete</button>
          </div>
        )}

        {selShop !== null && shops[selShop] && (
          <div className="flex w-52 flex-col gap-2 text-xs">
            <b>Shopfront #{selShop}</b>
            <label className="flex flex-col">sign
              <input className="rounded bg-[#0e1420] p-1" value={shops[selShop]!.label}
                onChange={(e) => setShops((ss) => ss.map((s, i) => (i === selShop ? { ...s, label: e.target.value } : s)))} />
            </label>
            <input type="color" value={shops[selShop]!.color}
              onChange={(e) => setShops((ss) => ss.map((s, i) => (i === selShop ? { ...s, color: e.target.value } : s)))} />
            <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => setShops((ss) => ss.map((s, i) => (i === selShop ? { ...s, ry: (s.ry + Math.PI / 2) % (Math.PI * 2) } : s)))}>rotate 90°</button>
            <button className="rounded bg-sky-700 px-2 py-0.5" onClick={() => setShops((ss) => ss.map((s, i) => {
              if (i !== selShop) return s;
              // snap to the facade of the nearest building: pick closest block, sit on its face toward the shop
              let best: Block | null = null, bd = Infinity;
              for (const b of blocks) { const d2 = (b.x - s.x) ** 2 + (b.z - s.z) ** 2; if (d2 < bd) { bd = d2; best = b; } }
              if (!best) return s;
              const dx = s.x - best.x, dz = s.z - best.z;
              if (Math.abs(dx) > Math.abs(dz)) { const sgn = dx >= 0 ? 1 : -1; return { ...s, x: best.x + sgn * (best.w / 2 + 0.1), z: best.z, ry: sgn > 0 ? Math.PI / 2 : -Math.PI / 2 }; }
              const sgn = dz >= 0 ? 1 : -1; return { ...s, x: best.x, z: best.z + sgn * (best.d / 2 + 0.1), ry: sgn > 0 ? 0 : Math.PI };
            }))}>attach to nearest building</button>
            <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setShops((ss) => ss.filter((_, i) => i !== selShop)); setSelShop(null); }}>delete</button>
          </div>
        )}

        {selStall !== null && stalls[selStall] && (
          <div className="flex w-52 flex-col gap-2 text-xs">
            <b>Market stall #{selStall}</b>
            <label className="flex flex-col">goods
              <select className="rounded bg-[#0e1420] p-1" value={stalls[selStall]!.goods}
                onChange={(e) => setStalls((ss) => ss.map((s, i) => (i === selStall ? { ...s, goods: e.target.value } : s)))}>
                {["wine", "trdelnik", "gingerbread", "ornaments", "chestnuts", "klobasa", "globes", "cocoa", "pastry"].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label className="flex flex-col">sign
              <input className="rounded bg-[#0e1420] p-1" value={stalls[selStall]!.sign}
                onChange={(e) => setStalls((ss) => ss.map((s, i) => (i === selStall ? { ...s, sign: e.target.value } : s)))} />
            </label>
            <label className="flex flex-col">greeting
              <input className="rounded bg-[#0e1420] p-1" value={stalls[selStall]!.say}
                onChange={(e) => setStalls((ss) => ss.map((s, i) => (i === selStall ? { ...s, say: e.target.value } : s)))} />
            </label>
            <label className="flex items-center gap-2">canopy
              <input type="color" value={stalls[selStall]!.canopy}
                onChange={(e) => setStalls((ss) => ss.map((s, i) => (i === selStall ? { ...s, canopy: e.target.value } : s)))} />
            </label>
            <button className="rounded bg-white/15 px-2 py-0.5" onClick={() => setStalls((ss) => ss.map((s, i) => (i === selStall ? { ...s, ry: (s.ry + Math.PI / 2) % (Math.PI * 2) } : s)))}>rotate 90°</button>
            <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setStalls((ss) => ss.filter((_, i) => i !== selStall)); setSelStall(null); }}>delete</button>
          </div>
        )}

        {selRink !== null && rinks[selRink] && (
          <div className="flex w-44 flex-col gap-2 text-xs">
            <b>Ice rink #{selRink}</b>
            <p className="text-[10px] text-white/50">Drag to move (penguin + skaters move with it).</p>
            <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setRinks((rs) => rs.filter((_, i) => i !== selRink)); setSelRink(null); }}>delete</button>
          </div>
        )}

        {selFarb !== null && farbank[selFarb] && (
          <div className="flex w-44 flex-col gap-2 text-xs">
            <b>Far-bank building #{selFarb}</b>
            <label className="flex items-center justify-between">height
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={farbank[selFarb]!.h}
                onChange={(e) => setFarbank((bs) => bs.map((b, i) => (i === selFarb ? { ...b, h: Number(e.target.value) || b.h } : b)))} />
            </label>
            <label className="flex items-center justify-between">width
              <input type="number" className="w-16 rounded bg-[#0e1420] p-1" value={farbank[selFarb]!.w}
                onChange={(e) => setFarbank((bs) => bs.map((b, i) => (i === selFarb ? { ...b, w: Number(e.target.value) || b.w } : b)))} />
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={!!farbank[selFarb]!.church}
              onChange={(e) => setFarbank((bs) => bs.map((b, i) => (i === selFarb ? { ...b, church: e.target.checked } : b)))} />church (spire)</label>
            <p className="text-[10px] text-white/50">Wheel over a building also changes its height.</p>
            <button className="rounded bg-red-600 px-2 py-0.5" onClick={() => { setFarbank((bs) => bs.filter((_, i) => i !== selFarb)); setSelFarb(null); }}>delete</button>
          </div>
        )}
      </div>
    </div>
  );
}
