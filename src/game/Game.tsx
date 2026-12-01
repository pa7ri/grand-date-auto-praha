import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { World } from "./Scene";
import MapEditor from "./MapEditor";
import Joystick from "./Joystick";
import CoffeeMinigame from "./CoffeeMinigame";
import { radarOffset } from "./controls";
import {
  HERO_NAME, HER_NAME, FINAL_MESSAGE, ENDING_PAGES, INTRO_PAGES, LOCATION_PROMPT, LOCATION_WRONG, LOCATION_RIGHT,
  SHOP_WELCOME, WAITRESS_INTRO, SWEET_PROMPT, SWEET_WRONG, SWEET_DONE,
  COFFEE_INTRO, COFFEE_DONE, SUIT_PROMPT, SUIT_BAD, SUIT_GOOD,
} from "./config";
import {
  ITEMS, THEATRE, BAKERY_SHELF, COFFEE_BAR, SUIT_RACK, EXIT_DOOR, INTERACT_RADIUS,
  SHOP_CHOICES, SWEETS, SUITS,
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
  const touch = useRef<Input>({ fwd: 0, turn: 0, sprint: false });
  const blocked = useRef(true);
  const [, setTick] = useState(0);
  const [ready, setReady] = useState(false);

  // UI state (separate from the pure game state)
  const [introPage, setIntroPage] = useState(0);
  const [endPage, setEndPage] = useState(0);
  const [panel, setPanel] = useState<Panel>({ kind: "none" });
  const [line, setLine] = useState(""); // transient dialog feedback line
  const [coffeeProgress, setCoffeeProgress] = useState(0);

  const dialogOpen = game.stage === "intro" || panel.kind !== "none";

  function syncInput() {
    if (blocked.current) {
      input.current = { fwd: 0, turn: 0, sprint: false, paused: true };
      return;
    }
    const k = keys.current;
    const keyboard = ["w", "s", "a", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].some((key) => k.has(key));
    input.current = keyboard ? {
      fwd: (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 0.6 : 0),
      turn: (k.has("a") || k.has("arrowleft") ? 1 : 0) - (k.has("d") || k.has("arrowright") ? 1 : 0),
      sprint: k.has("shift"),
    } : { ...touch.current };
  }

  function clearInput() {
    keys.current.clear();
    touch.current = { fwd: 0, turn: 0, sprint: false };
    syncInput();
    game.speed = 0;
  }

  function joystickChange(value: Input) {
    touch.current = value;
    syncInput();
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (blocked.current) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      keys.current.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === "e" && !e.repeat) tryInteract();
      syncInput();
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.key.toLowerCase()); syncInput(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    window.addEventListener("blur", clearInput);
    document.addEventListener("visibilitychange", clearInput);
    const id = setInterval(() => setTick((n) => n + 1), 100);
    (window as unknown as { __game: unknown }).__game = game;
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", clearInput); document.removeEventListener("visibilitychange", clearInput); clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  // While a dialog is open, freeze movement so the hero doesn't wander.
  useEffect(() => {
    blocked.current = dialogOpen || game.stage === "failed" || game.stage === "won";
    clearInput();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen, game.stage]);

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
    if (blocked.current) return;
    const near = nearStation();
    if (!near) return;
    if (near === "exit") { exitShop(game); game.toast = `¡Corre al Teatro Nacional, ${HER_NAME} te está esperando!`; game.toastT = 3; return; }
    setLine("");
    blocked.current = true;
    clearInput();
    setPanel({ kind: near });
  }

  const obj = objective(game);
  const mission = game.stage === "pick-location" || game.stage === "shopping" ? 1 : game.stage === "inside" ? 2 : game.stage === "run" ? 3 : 0;
  const near = nearStation();

  return (
    <div className="game-shell relative w-full overflow-hidden bg-background select-none" data-scene-ready={ready ? "" : undefined}>
      <Canvas shadows camera={{ fov: 60, near: 0.1, far: 400 }} dpr={[1, 1.5]}>
        <World game={game} input={input} onReady={() => setReady(true)} />
      </Canvas>

      {/* HUD */}
      <div className="game-player-hud pointer-events-none absolute text-right">
        <div className="gta-title text-3xl text-hud-money">{HERO_NAME.toUpperCase()}</div>
        {game.stage === "run" && (
          <div className={`gta-title text-5xl ${game.timeLeft < 15 ? "text-destructive" : "text-hud"}`}>
            {Math.floor(Math.ceil(game.timeLeft) / 60)}:{String(Math.ceil(game.timeLeft) % 60).padStart(2, "0")}
          </div>
        )}
      </div>

      {mission > 0 && (
        <div className="game-mission-hud pointer-events-none absolute max-w-xs rounded-md bg-hud-panel p-3 text-hud">
          <div className="gta-title text-xl text-hud-money">Misión {mission} de 3</div>
          {game.stage === "pick-location" && <p className="mt-1 text-sm">Encuentra las mejores galletas de la ciudad.</p>}
          {game.stage === "shopping" && <p className="mt-1 text-sm">Llega a Marks &amp; Spencer: camina hacia el marcador de la puerta.</p>}
          {game.stage === "inside" && (
            <ul className="mt-1 text-sm">
              {ITEMS.map((i) => <li key={i.id} className={game.got[i.id] ? "line-through opacity-60" : ""}>{game.got[i.id] ? "✓" : "○"} {i.label}</li>)}
            </ul>
          )}
          {game.stage === "run" && <p className="mt-1 text-sm">¡Corre al Teatro Nacional! {HER_NAME} te espera con su vestido verde oscuro.</p>}
        </div>
      )}

      {game.toastT > 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-1/4 text-center gta-title text-4xl text-hud-money gta-stroke">{game.toast}</div>
      )}

      {/* Snowstorm freeze vignette on the wrong turn */}
      {game.freezing > 0.02 && (
        <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(circle, transparent ${60 - game.freezing * 45}%, rgba(200,224,255,${game.freezing * 0.85}) 100%)` }}>
          {game.freezing > 0.5 && <div className="absolute inset-x-0 top-1/3 text-center gta-title text-3xl text-hud gta-stroke">❄ DEMASIADO FRÍO, ¡REGRESA! ❄</div>}
        </div>
      )}

      {/* Interaction prompt */}
      {!dialogOpen && near && (
        <div className="game-interact absolute flex justify-center">
          <button className="hud-cta" onClick={tryInteract}>
            {near === "exit" ? "Salir de la tienda" : near === "sweets" ? "Ver la panadería" : near === "coffee" ? "Preparar el café" : "Elegir un traje"} <span className="hidden opacity-70 md:inline">(E)</span>
          </button>
        </div>
      )}

      {obj && !dialogOpen && <Radar px={game.pos.x} pz={game.pos.z} heading={game.heading} tx={obj.x} tz={obj.z} />}

      {/* Touch controls */}
      {!dialogOpen && (game.stage === "shopping" || game.stage === "run" || game.stage === "inside") && (
        <Joystick onChange={joystickChange} />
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
            {introPage < INTRO_PAGES.length - 1 ? "Siguiente" : "¡Vamos!"}
          </button>
          {introPage === 0 && <p className="mt-4 text-xs text-hud opacity-60"><span className="desktop-control-help">W/↑ caminar · A/D girar · Shift correr · E interactuar</span><span className="mobile-control-help">Desliza el joystick para moverte. Toca los avisos para interactuar.</span></p>}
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
        <Dialog title="Panadería M&S: dulces" body={line || SWEET_PROMPT}>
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

      {/* === Coffee minigame: prepare the drink with touch-friendly tools === */}
      {panel.kind === "coffee" && (
        <Dialog title="La Marzocco · Flat white" body={COFFEE_INTRO}>
          <CoffeeMinigame
            completed={coffeeProgress}
            onProgress={setCoffeeProgress}
            onFinish={() => { finishCoffee(game); setPanel({ kind: "none" }); game.toast = COFFEE_DONE; game.toastT = 3; }}
            onClose={() => setPanel({ kind: "none" })}
          />
        </Dialog>
      )}

      {/* === Suit pick (at the menswear suit shelves) === */}
      {panel.kind === "suit" && (
        <Dialog title="Ropa de caballero: trajes" body={line || SUIT_PROMPT}>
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
                {endPage < ENDING_PAGES.length - 1 ? "Siguiente" : "❤"}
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
  return <div className="game-screen absolute inset-0 overflow-y-auto bg-hud-overlay text-center"><div>{children}</div></div>;
}

function Dialog({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [title]);
  return (
    <div className="game-dialog-overlay absolute inset-0 flex items-center justify-center bg-hud-overlay">
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="game-dialog w-full max-w-md overflow-y-auto rounded-lg bg-hud-panel text-center" onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), summary"));
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }}>
        <div className="gta-title text-2xl text-hud-money gta-stroke">{title}</div>
        <p className="mx-auto mt-3 max-w-sm text-hud">{body}</p>
        <div className="mt-5 flex flex-col gap-2">{children}</div>
      </div>
    </div>
  );
}

function Radar({ px, pz, heading, tx, tz }: { px: number; pz: number; heading: number; tx: number; tz: number }) {
  const R = 60, scale = 0.6;
  const offset = radarOffset({ x: px, z: pz }, { x: tx, z: tz }, heading);
  let rx = offset.x * scale, ry = offset.y * scale;
  const len = Math.hypot(rx, ry);
  if (len > R - 6) { rx = (rx / len) * (R - 6); ry = (ry / len) * (R - 6); }
  const isTheatre = tx === THEATRE.x;
  return (
    <svg className="game-radar pointer-events-none absolute" role="img" aria-label="Radar: dirección del objetivo" viewBox={`0 0 ${R * 2} ${R * 2}`} width={R * 2} height={R * 2}>
      <circle cx={R} cy={R} r={R - 2} className="fill-hud-radar stroke-hud" strokeWidth={3} />
      <polygon points={`${R},${R - 7} ${R - 5},${R + 5} ${R + 5},${R + 5}`} className="fill-hud" />
      <circle cx={R + rx} cy={R + ry} r={6} className={isTheatre ? "fill-hud-heart" : "fill-hud-money"} />
    </svg>
  );
}
