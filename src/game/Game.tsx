import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { World } from "./Scene";
import MapEditor from "./MapEditor";
import {
  HERO_NAME, HER_NAME, FINAL_MESSAGE, ENDING_PAGES, INTRO_PAGES, LOCATION_PROMPT, LOCATION_WRONG, LOCATION_RIGHT,
  SHOP_WELCOME, WAITRESS_INTRO, SWEET_PROMPT, SWEET_WRONG, SWEET_DONE,
  BARISTA_INTRO, COFFEE_INTRO, COFFEE_WRONG, COFFEE_DONE, SUIT_PROMPT, SUIT_BAD, SUIT_GOOD,
} from "./config";
import {
  ITEMS, THEATRE, BAKERY_SHELF, COFFEE_BAR, SUIT_RACK, EXIT_DOOR, INTERACT_RADIUS,
  SHOP_CHOICES, SWEETS, COFFEE_STEPS, SUITS,
  newGame, objective, retryRun, beginShopping, pickLocation, toggleSweet, confirmSweets, finishCoffee, pickSuit, exitShop, dist,
  type Input,
} from "./logic";

// Emoji "images" for the sweet grid (image-driven selection, no external assets).
const SWEET_EMOJI: Record<string, string> = {
  "pistachio-croissant": "🍩",
  "sprinkle-muffin": "🧁",
  "pudding": "🍮",
  "vanilla-icecream": "🍦",
  "white-choc-lemon": "🍪",
  "choco-bar": "🍫",
};
const SWEET_BG: Record<string, string> = {
  "pistachio-croissant": "#cde0a6",
  "sprinkle-muffin": "#f3c9d6",
  "pudding": "#e7c27a",
  "vanilla-icecream": "#f3ead2",
  "white-choc-lemon": "#efe3b0",
  "choco-bar": "#6b4a33",
};

type Panel =
  | { kind: "none" }
  | { kind: "location" }
  | { kind: "sweets" }
  | { kind: "coffee" }
  | { kind: "suit" };

export default function Game() {
  const game = useRef(newGame()).current;
  const input = useRef<Input>({ fwd: 0, turn: 0, sprint: false });
  const keys = useRef(new Set<string>());
  const touch = useRef({ fwd: 0, turn: 0 });
  const [, setTick] = useState(0);
  const [ready, setReady] = useState(false);

  // UI state (separate from the pure game state)
  const [introPage, setIntroPage] = useState(0);
  const [endPage, setEndPage] = useState(0);
  const [panel, setPanel] = useState<Panel>({ kind: "none" });
  const [line, setLine] = useState(""); // transient dialog feedback line
  const [coffeeOrder, setCoffeeOrder] = useState<number[]>([]); // current drag order (indices into COFFEE_STEPS)
  const dragFrom = useRef<number | null>(null);

  const dialogOpen = game.stage === "intro" || panel.kind !== "none";

  useEffect(() => {
    const sync = () => {
      const k = keys.current;
      const f = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 0.6 : 0);
      const t = (k.has("a") || k.has("arrowleft") ? 1 : 0) - (k.has("d") || k.has("arrowright") ? 1 : 0);
      input.current = { fwd: f || touch.current.fwd, turn: t || touch.current.turn, sprint: k.has("shift") || touch.current.fwd > 0 };
    };
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === "e") tryInteract();
      sync();
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.key.toLowerCase()); sync(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    const id = setInterval(() => { sync(); setTick((n) => n + 1); }, 100);
    (window as unknown as { __game: unknown }).__game = game;
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  // While a dialog is open, freeze movement so the hero doesn't wander.
  useEffect(() => {
    if (dialogOpen) { keys.current.clear(); touch.current = { fwd: 0, turn: 0 }; input.current = { fwd: 0, turn: 0, sprint: false }; }
  }, [dialogOpen]);

  const hold = (fwd: number, turn: number) => ({
    onPointerDown: () => { touch.current = { fwd: fwd || touch.current.fwd, turn: turn || touch.current.turn }; },
    onPointerUp: () => { touch.current = { fwd: fwd ? 0 : touch.current.fwd, turn: turn ? 0 : touch.current.turn }; },
    onPointerLeave: () => { touch.current = { fwd: fwd ? 0 : touch.current.fwd, turn: turn ? 0 : touch.current.turn }; },
  });

  // Which interior station (if any) is the hero standing next to?
  function nearStation(): "sweets" | "coffee" | "suit" | "exit" | null {
    if (game.stage !== "inside") return null;
    if (!game.got.cookies && dist(game.pos, BAKERY_SHELF) < INTERACT_RADIUS) return "sweets";
    if (!game.got.coffee && dist(game.pos, COFFEE_BAR) < INTERACT_RADIUS) return "coffee";
    if (!game.got.suit && dist(game.pos, SUIT_RACK) < INTERACT_RADIUS) return "suit";
    if (game.got.cookies && game.got.coffee && game.got.suit && dist(game.pos, EXIT_DOOR) < INTERACT_RADIUS) return "exit";
    return null;
  }

  function tryInteract() {
    const near = nearStation();
    if (!near) return;
    if (near === "exit") { exitShop(game); game.toast = `¡Corre al Teatro Nacional — ${HER_NAME} te está esperando!`; game.toastT = 3; return; }
    setLine("");
    if (near === "coffee") {
      // shuffle the step cards for the drag-and-drop puzzle
      const shuffled = COFFEE_STEPS.map((_, i) => i);
      for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!]; }
      setCoffeeOrder(shuffled);
    }
    setPanel({ kind: near });
  }

  const obj = objective(game);
  const mission = game.stage === "pick-location" || game.stage === "shopping" ? 1 : game.stage === "inside" ? 2 : game.stage === "run" ? 3 : 0;
  const near = nearStation();

  return (
    <div className="relative h-screen w-full overflow-hidden bg-background select-none" data-scene-ready={ready ? "" : undefined}>
      <Canvas shadows camera={{ fov: 60, near: 0.1, far: 400 }} dpr={[1, 1.5]}>
        <World game={game} input={input} onReady={() => setReady(true)} />
      </Canvas>

      {/* HUD */}
      <div className="pointer-events-none absolute right-4 top-4 text-right">
        <div className="gta-title text-3xl text-hud-money">{HERO_NAME.toUpperCase()}</div>
        {game.stage === "run" && (
          <div className={`gta-title text-5xl ${game.timeLeft < 15 ? "text-destructive" : "text-hud"}`}>
            {Math.floor(Math.ceil(game.timeLeft) / 60)}:{String(Math.ceil(game.timeLeft) % 60).padStart(2, "0")}
          </div>
        )}
      </div>

      {mission > 0 && (
        <div className="pointer-events-none absolute left-4 top-4 max-w-xs rounded-md bg-hud-panel p-3 text-hud">
          <div className="gta-title text-xl text-hud-money">Misión {mission} de 3</div>
          {game.stage === "pick-location" && <p className="mt-1 text-sm">Encuentra las mejores galletas de la ciudad.</p>}
          {game.stage === "shopping" && <p className="mt-1 text-sm">Llega a Marks &amp; Spencer — camina hacia el marcador de la puerta.</p>}
          {game.stage === "inside" && (
            <ul className="mt-1 text-sm">
              {ITEMS.map((i) => <li key={i.id} className={game.got[i.id] ? "line-through opacity-60" : ""}>{game.got[i.id] ? "✓" : "○"} {i.label}</li>)}
            </ul>
          )}
          {game.stage === "run" && <p className="mt-1 text-sm">¡Corre al Teatro Nacional — {HER_NAME} te espera con su vestido verde oscuro!</p>}
        </div>
      )}

      {game.toastT > 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-1/4 text-center gta-title text-4xl text-hud-money gta-stroke">{game.toast}</div>
      )}

      {/* Snowstorm freeze vignette on the wrong turn */}
      {game.freezing > 0.02 && (
        <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(circle, transparent ${60 - game.freezing * 45}%, rgba(200,224,255,${game.freezing * 0.85}) 100%)` }}>
          {game.freezing > 0.5 && <div className="absolute inset-x-0 top-1/3 text-center gta-title text-3xl text-hud gta-stroke">❄ DEMASIADO FRÍO — ¡REGRESA! ❄</div>}
        </div>
      )}

      {/* Interaction prompt */}
      {!dialogOpen && near && (
        <div className="absolute inset-x-0 bottom-28 flex justify-center">
          <button className="hud-cta" onClick={tryInteract}>
            {near === "exit" ? "Salir de la tienda" : near === "sweets" ? "Ver la panadería" : near === "coffee" ? "Preparar el café" : "Elegir un traje"} <span className="opacity-70">(E)</span>
          </button>
        </div>
      )}

      {obj && !dialogOpen && <Radar px={game.pos.x} pz={game.pos.z} heading={game.heading} tx={obj.x} tz={obj.z} />}

      {/* Touch controls */}
      {!dialogOpen && (game.stage === "shopping" || game.stage === "run" || game.stage === "inside") && (
        <div className="absolute bottom-6 right-6 grid grid-cols-3 gap-2 md:hidden">
          <span /><button className="hud-btn" {...hold(1, 0)}>▲</button><span />
          <button className="hud-btn" {...hold(0, 1)}>◀</button><span /><button className="hud-btn" {...hold(0, -1)}>▶</button>
        </div>
      )}

      {/* === Intro (paged briefing) === */}
      {game.stage === "intro" && (
        <Screen>
          <div className="gta-title text-6xl text-hud-money gta-stroke md:text-8xl">Grand Date Auto</div>
          <div className="gta-title mt-1 text-2xl text-hud">Praha Stories</div>
          <p className="mx-auto mt-6 max-w-md text-lg text-hud">{INTRO_PAGES[introPage]}</p>
          <p className="mt-4 text-sm text-hud opacity-70">{introPage + 1} / {INTRO_PAGES.length}</p>
          <button
            className="hud-cta mt-6"
            onClick={() => {
              if (introPage < INTRO_PAGES.length - 1) setIntroPage((p) => p + 1);
              else { beginShopping(game); setPanel({ kind: "location" }); }
            }}
          >
            {introPage < INTRO_PAGES.length - 1 ? "Siguiente ▶" : "¡Vamos!"}
          </button>
          {introPage === 0 && <p className="mt-4 text-xs text-hud opacity-60">W/↑ caminar · A/D girar · Shift correr · E interactuar</p>}
        </Screen>
      )}

      {/* === Location pick === */}
      {panel.kind === "location" && (
        <Dialog title="¿Las mejores galletas de la ciudad?" body={line || LOCATION_PROMPT}>
          {SHOP_CHOICES.map((c) => (
            <button
              key={c.id}
              className="hud-cta"
              onClick={() => {
                if (pickLocation(game, c.id)) {
                  setPanel({ kind: "none" }); setLine("");
                  game.toast = LOCATION_RIGHT; game.toastT = 2.5;
                } else {
                  setLine(LOCATION_WRONG[c.id] ?? "Esa no.");
                }
              }}
            >
              {c.label}
            </button>
          ))}
        </Dialog>
      )}

      {/* === Sweets: image-driven select/deselect grid, then confirm === */}
      {panel.kind === "sweets" && (
        <Dialog title="Panadería M&S — dulces" body={line || SWEET_PROMPT}>
          {game.cookiesPicked.length === 0 && !line && (
            <p className="mb-1 rounded bg-black/20 p-2 text-xs italic text-hud">{WAITRESS_INTRO}</p>
          )}
          <div className="grid grid-cols-3 gap-2">
            {SWEETS.map((s) => {
              const sel = game.cookiesPicked.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => { toggleSweet(game, s.id); setLine(""); setTick((n) => n + 1); }}
                  className={`relative flex flex-col items-center gap-1 rounded-lg border-2 p-2 transition ${sel ? "border-hud-money ring-2 ring-hud-money" : "border-transparent opacity-90 hover:opacity-100"}`}
                  style={{ background: SWEET_BG[s.id] }}
                >
                  <span className="text-4xl leading-none drop-shadow">{SWEET_EMOJI[s.id]}</span>
                  <span className="text-[10px] font-semibold leading-tight text-[#2d1a12] text-center">{s.label}</span>
                  {sel && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-hud-money text-xs text-black">✓</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-hud opacity-70">{game.cookiesPicked.length} seleccionados</p>
          <button
            className="hud-cta mt-1"
            disabled={game.cookiesPicked.length === 0}
            onClick={() => {
              if (confirmSweets(game)) { setPanel({ kind: "none" }); game.toast = SWEET_DONE; game.toastT = 3; }
              else setLine(SWEET_WRONG);
            }}
          >
            Confirmar
          </button>
          <button className="hud-btn mt-1" onClick={() => setPanel({ kind: "none" })}>Cerrar</button>
        </Dialog>
      )}

      {/* === Coffee minigame: drag the shuffled steps into the right order === */}
      {panel.kind === "coffee" && (
        <Dialog title="La Marzocco" body={line || COFFEE_INTRO}>
          {!line && <p className="mb-1 rounded bg-black/20 p-2 text-xs italic text-hud">{BARISTA_INTRO}</p>}
          <p className="mb-2 text-xs text-hud opacity-80">Pon los pasos en orden (1 → 6): arrastra, o usa ▲▼. Verde ✓ = lugar correcto.</p>
          <ul className="flex flex-col gap-1">
            {coffeeOrder.map((stepIdx, pos) => {
              const right = stepIdx === pos; // this step is in its correct slot
              const move = (dir: number) => setCoffeeOrder((o) => {
                const j = pos + dir; if (j < 0 || j >= o.length) return o;
                const n = [...o]; [n[pos], n[j]] = [n[j]!, n[pos]!]; return n;
              });
              return (
                <li
                  key={stepIdx}
                  draggable
                  onDragStart={() => (dragFrom.current = pos)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    const from = dragFrom.current; dragFrom.current = null;
                    if (from === null || from === pos) return;
                    setCoffeeOrder((o) => { const n = [...o]; const [m] = n.splice(from, 1); n.splice(pos, 0, m!); return n; });
                    setLine("");
                  }}
                  className={`flex items-center gap-2 rounded border-2 px-3 py-2 text-sm text-hud transition ${right ? "border-emerald-500 bg-emerald-900/30" : "border-hud/30 bg-hud-panel"}`}
                >
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-hud-money text-xs text-black">{pos + 1}</span>
                  <span className="text-lg">{["⚙️", "🫓", "🔩", "☕", "🥛", "🎨"][stepIdx]}</span>
                  <span className="flex-1 cursor-grab active:cursor-grabbing">{COFFEE_STEPS[stepIdx]}</span>
                  {right && <span className="text-emerald-400">✓</span>}
                  <span className="flex flex-col leading-none">
                    <button className="px-1 text-xs opacity-70 hover:opacity-100" onClick={() => move(-1)}>▲</button>
                    <button className="px-1 text-xs opacity-70 hover:opacity-100" onClick={() => move(1)}>▼</button>
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            className="hud-cta mt-3"
            onClick={() => {
              const correct = coffeeOrder.every((v, i) => v === i);
              if (correct) { finishCoffee(game); setPanel({ kind: "none" }); game.toast = COFFEE_DONE; game.toastT = 3; }
              else setLine(COFFEE_WRONG);
            }}
          >
            Prepáralo ☕
          </button>
          <button className="hud-btn mt-1" onClick={() => setPanel({ kind: "none" })}>Cerrar</button>
        </Dialog>
      )}

      {/* === Suit pick (at the menswear suit shelves) === */}
      {panel.kind === "suit" && (
        <Dialog title="Ropa de caballero — trajes" body={line || SUIT_PROMPT}>
          {SUITS.map((s) => (
            <button
              key={s.id}
              className="hud-cta"
              onClick={() => {
                if (pickSuit(game, s.id)) { setPanel({ kind: "none" }); game.toast = SUIT_GOOD; game.toastT = 3; }
                else setLine(SUIT_BAD[s.id] ?? "No para esta noche.");
              }}
            >
              {s.label}
            </button>
          ))}
          <button className="hud-btn mt-2" onClick={() => setPanel({ kind: "none" })}>Cerrar</button>
        </Dialog>
      )}

      {/* Shop welcome toast on first entering */}
      {game.stage === "inside" && panel.kind === "none" && game.toastT <= 0 && !game.got.cookies && !game.got.coffee && !game.got.suit && game.cookiesPicked.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-44 text-center text-sm text-hud opacity-80">{SHOP_WELCOME}</div>
      )}

      {game.stage === "failed" && (
        <Screen>
          <div className="gta-title text-7xl text-destructive gta-stroke">Misión Fallida</div>
          <p className="mt-4 text-hud">¡Demasiado tarde! {HER_NAME} está golpeando el piso con el pie...</p>
          <button className="hud-cta mt-6" onClick={() => { retryRun(game); setPanel({ kind: "none" }); }}>Intentar de nuevo</button>
        </Screen>
      )}
      {game.stage === "won" && (
        <Screen>
          {endPage < ENDING_PAGES.length ? (
            <>
              <div className="gta-title text-5xl text-hud-money gta-stroke md:text-6xl">¡Misión Superada!</div>
              <p className="mx-auto mt-6 max-w-md text-lg text-hud">{ENDING_PAGES[endPage]}</p>
              <p className="mt-3 text-xs text-hud opacity-60">{endPage + 1} / {ENDING_PAGES.length}</p>
              <button className="hud-cta mt-5" onClick={() => setEndPage((p) => p + 1)}>
                {endPage < ENDING_PAGES.length - 1 ? "Siguiente ▶" : "❤"}
              </button>
            </>
          ) : (
            <>
              <div className="gta-title text-6xl text-hud-money gta-stroke md:text-8xl">Feliz Navidad Amor ❤</div>
              <div className="gta-title mt-2 text-3xl text-hud">Te deseo unos dias preciosos rodeado de gente que te cuida y quiere mucho</div>
              <p className="mx-auto mt-6 max-w-md text-lg text-hud">{FINAL_MESSAGE}</p>
            </>
          )}
        </Screen>
      )}
      {!ready && <div className="absolute inset-0 grid place-items-center bg-background gta-title text-4xl text-hud-money">Cargando Praha...</div>}
      <MapEditor />
    </div>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 grid place-items-center bg-hud-overlay p-6 text-center"><div>{children}</div></div>;
}

function Dialog({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-hud-overlay p-6">
      <div className="w-full max-w-md rounded-lg bg-hud-panel p-6 text-center">
        <div className="gta-title text-2xl text-hud-money gta-stroke">{title}</div>
        <p className="mx-auto mt-3 max-w-sm text-hud">{body}</p>
        <div className="mt-5 flex flex-col gap-2">{children}</div>
      </div>
    </div>
  );
}

function Radar({ px, pz, heading, tx, tz }: { px: number; pz: number; heading: number; tx: number; tz: number }) {
  const R = 60, scale = 0.6;
  const dx = tx - px, dz = tz - pz;
  // Project the world-space delta into the player's frame. Forward is
  // (sin heading, cos heading) — the same vector step() moves the hero along —
  // and right is (cos heading, -sin heading). The camera sits behind the hero
  // looking forward, so forward maps to screen-up.
  const sh = Math.sin(heading), ch = Math.cos(heading);
  const right = dx * ch - dz * sh;
  const forward = dx * sh + dz * ch;
  let rx = right * scale, ry = -forward * scale; // screen: +x right, forward → up (−y)
  const len = Math.hypot(rx, ry);
  if (len > R - 6) { rx = (rx / len) * (R - 6); ry = (ry / len) * (R - 6); }
  const isTheatre = tx === THEATRE.x;
  return (
    <svg className="pointer-events-none absolute bottom-6 left-6" width={R * 2} height={R * 2}>
      <circle cx={R} cy={R} r={R - 2} className="fill-hud-radar stroke-hud" strokeWidth={3} />
      <polygon points={`${R},${R - 7} ${R - 5},${R + 5} ${R + 5},${R + 5}`} className="fill-hud" />
      <circle cx={R + rx} cy={R + ry} r={6} className={isTheatre ? "fill-hud-heart" : "fill-hud-money"} />
    </svg>
  );
}
