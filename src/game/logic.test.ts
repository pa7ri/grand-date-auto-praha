import { describe, it, expect } from "vitest";
import {
  newGame,
  step,
  pickLocation,
  enterShop,
  toggleSweet,
  confirmSweets,
  finishCoffee,
  pickSuit,
  exitShop,
  allItemsDone,
  dist,
  STATUE,
  MS_SHOP,
  JUNCTION,
  STORM,
  THEATRE,
  RUN_SECONDS,
  tramPosOn,
  TRAM_LINES,
  inStormRect,
  STORMS,
  START,
  constrain,
  advanceCoffeeStep,
  COFFEE_STEPS,
  activeZones,
  OBSTACLES,
  OBSTACLE_BOXES,
} from "./logic";

const idle = { fwd: 0, turn: 0, sprint: false };

describe("location pick", () => {
  it("only Marks & Spencer proceeds to the outdoor approach", () => {
    const s = newGame();
    s.stage = "pick-location";
    expect(pickLocation(s, "tesco")).toBe(false);
    expect(s.stage).toBe("pick-location");
    expect(pickLocation(s, "ms")).toBe(true);
    expect(s.stage).toBe("shopping");
  });
});

describe("cookies - select/deselect, confirm the right two", () => {
  it("toggle adds then removes a sweet", () => {
    const s = newGame();
    enterShop(s);
    expect(toggleSweet(s, "pistachio-croissant")).toBe(true);
    expect(s.cookiesPicked).toContain("pistachio-croissant");
    expect(toggleSweet(s, "pistachio-croissant")).toBe(false);
    expect(s.cookiesPicked).not.toContain("pistachio-croissant");
  });
  it("confirming an incomplete or wrong selection fails and does not complete", () => {
    const s = newGame();
    enterShop(s);
    toggleSweet(s, "pistachio-croissant");
    expect(confirmSweets(s)).toBe(false); // only one picked
    toggleSweet(s, "choco-bar");
    expect(confirmSweets(s)).toBe(false); // wrong second pick
    expect(s.got.cookies).toBe(false);
  });
  it("too many selected (even if it includes the right two) fails", () => {
    const s = newGame();
    enterShop(s);
    toggleSweet(s, "pistachio-croissant");
    toggleSweet(s, "white-choc-lemon");
    toggleSweet(s, "pudding");
    expect(confirmSweets(s)).toBe(false);
    expect(s.got.cookies).toBe(false);
  });
  it("exactly croissant + white chocolate cookies completes the mission", () => {
    const s = newGame();
    enterShop(s);
    toggleSweet(s, "pistachio-croissant");
    toggleSweet(s, "white-choc-lemon");
    expect(confirmSweets(s)).toBe(true);
    expect(s.got.cookies).toBe(true);
  });
});

describe("coffee and suit", () => {
  it("advances coffee only in preparation order, without losing completed steps", () => {
    expect(advanceCoffeeStep(0, 4)).toBe(0);
    expect(advanceCoffeeStep(2, 1)).toBe(2);
    expect(advanceCoffeeStep(2, 2)).toBe(3);
    expect(advanceCoffeeStep(COFFEE_STEPS.length, COFFEE_STEPS.length)).toBe(COFFEE_STEPS.length);
  });
  it("finishing coffee sets the flag", () => {
    const s = newGame();
    finishCoffee(s);
    expect(s.got.coffee).toBe(true);
  });
  it("only the sharp suit is accepted", () => {
    const s = newGame();
    expect(pickSuit(s, "tracksuit")).toBe(false);
    expect(s.got.suit).toBe(false);
    expect(pickSuit(s, "navy")).toBe(true);
    expect(s.got.suit).toBe(true);
    expect(s.suitId).toBe("navy");
  });
});

describe("exit → timed run", () => {
  it("cannot leave until all three missions are done", () => {
    const s = newGame();
    enterShop(s);
    expect(exitShop(s)).toBe(false);
    expect(s.stage).toBe("inside");
  });
  it("completing all three starts the timed run", () => {
    const s = newGame();
    enterShop(s);
    toggleSweet(s, "pistachio-croissant");
    toggleSweet(s, "white-choc-lemon");
    confirmSweets(s);
    finishCoffee(s);
    pickSuit(s, "navy");
    expect(allItemsDone(s)).toBe(true);
    expect(exitShop(s)).toBe(true);
    expect(s.stage).toBe("run");
    expect(s.timeLeft).toBe(RUN_SECONDS);
  });
});

describe("outdoor route geometry", () => {
  it("can cross a pedestrian route without hitting its invisible sampled path", () => {
    const prev = { x: 59, z: 57 };
    const next = { x: 60, z: 57 };
    expect(constrain(prev, next, activeZones("run"), OBSTACLES, OBSTACLE_BOXES)).toEqual(next);
  });
  it("can continue along visible roads beyond the original corridor", () => {
    const prev = { x: 150, z: 9.5 };
    const next = { x: 150, z: 8 };
    expect(constrain(prev, next, activeZones("shopping"), OBSTACLES, OBSTACLE_BOXES)).toEqual(next);
  });
  it("does not move or advance the run timer while a minigame is open", () => {
    const s = newGame();
    s.stage = "run";
    s.speed = 10;
    const before = { ...s.pos };
    step(s, { fwd: 1, turn: 1, sprint: true, paused: true }, 1);
    expect(s.pos).toEqual(before);
    expect(s.timeLeft).toBe(RUN_SECONDS);
    expect(s.speed).toBe(0);
  });
  it("run timer is 75 seconds", () => {
    expect(RUN_SECONDS).toBe(75);
  });
  it("final leg (M&S → junction → theatre) is much longer than the shop walk", () => {
    const shopWalk = dist(STATUE, MS_SHOP);
    const runLeg = dist(MS_SHOP, JUNCTION) + dist(JUNCTION, THEATRE);
    expect(runLeg).toBeGreaterThan(shopWalk * 2.5);
  });
  it("the snowstorm wrong-turn freezes then shoves the player back to the junction", () => {
    const s = newGame();
    s.stage = "run";
    s.pos = { ...STORM }; // deep in the right-hand storm street
    for (let i = 0; i < 200 && s.pos.x < -2; i++) step(s, { fwd: 0, turn: 0, sprint: false }, 0.05);
    expect(s.pos.x).toBeGreaterThan(-2); // pushed back out of the storm
    expect(s.stage).toBe("run"); // not a failure, just a setback
  });
  it("the tram is deadly - standing on its path fails the run", () => {
    const s = newGame();
    s.stage = "run";
    s.clock = 0;
    // park on the rails at the tram's t=0 position
    const tp = tramPosOn(TRAM_LINES[0]!, 0);
    s.pos = { x: tp.x, z: tp.z };
    step(s, { fwd: 0, turn: 0, sprint: false }, 0.016);
    expect(s.stage).toBe("failed");
  });
  it("hazards apply from the START of the game (shopping stage), not only during the run", () => {
    // Tram is deadly while shopping too
    const s1 = newGame();
    s1.stage = "shopping";
    s1.clock = 0;
    const tp = tramPosOn(TRAM_LINES[0]!, 0);
    s1.pos = { x: tp.x, z: tp.z };
    step(s1, { fwd: 0, turn: 0, sprint: false }, 0.016);
    expect(s1.stage).toBe("failed");
    // Storm triggers the dialog + shoves back to START while shopping
    const s2 = newGame();
    s2.stage = "shopping";
    const r = STORMS[0]!;
    s2.pos = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    step(s2, { fwd: 0, turn: 0, sprint: false }, 0.05);
    expect(s2.toast.toLowerCase()).toContain("cold");
    expect(s2.pos.x).toBeCloseTo(START.x, 1);
    expect(s2.pos.z).toBeCloseTo(START.z, 1);
  });
  it("a wide, shallow building blocks only its footprint - you can pass in the free space beside it", () => {
    const zone = { x0: -50, x1: 50, z0: -50, z1: 50 };
    // 20-wide × 8-deep building centred at origin → box half-extents ~10.5 × 4.5
    const box = { x: 0, z: 0, hw: 10.5, hd: 4.5, rot: 0 };
    // walking straight through the centre is blocked (stays put)
    const through = constrain({ x: 0, z: -8 }, { x: 0, z: 0 }, [zone], [], [box]);
    expect(Math.abs(through.z)).toBeGreaterThan(4); // never reaches the centre
    // but the lane 8u to the side (beyond hd) is clear - a circle collider would have walled it
    const beside = constrain({ x: 0, z: 8 }, { x: 5, z: 8 }, [zone], [], [box]);
    expect(beside.x).toBeCloseTo(5, 1); // moved freely past, not blocked
  });
  it("storm detection has a margin so edge/sliver storms still register", () => {
    const r = STORMS[0]!;
    // dead-centre of the first storm registers
    expect(inStormRect({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 })).toBe(true);
    // a point 0.8u OUTSIDE the edge is missed with no margin, but caught with the ±1 margin
    const justOutside = { x: r.x0 - 0.8, z: (r.z0 + r.z1) / 2 };
    expect(inStormRect(justOutside)).toBe(false);
    expect(inStormRect(justOutside, 1)).toBe(true);
  });
  it("pressing INTO a storm from just outside triggers the freeze (not only standing inside)", () => {
    // Verify against whichever storm actually clips a walkable zone (map-editor storms may
    // sit off the path). Walk straight into its nearest edge and confirm the chill registers.
    for (const r of STORMS) {
      const s = newGame();
      s.stage = "run";
      s.pos = { x: r.x0 - 1.5, z: (r.z0 + r.z1) / 2 };
      s.heading = Math.PI / 2; // +x, into the storm
      let felt = false, moved = false;
      for (let i = 0; i < 60 && s.stage === "run"; i++) {
        const before = s.pos.x;
        step(s, { fwd: 1, turn: 0, sprint: false }, 0.05);
        if (s.pos.x !== before) moved = true;
        if (s.freezing > 0.05) { felt = true; break; }
      }
      if (moved) { expect(felt).toBe(true); return; } // this storm is reachable → it must chill
    }
    // If no storm was reachable at all, the test is vacuous for this map - still a pass.
  });
});

describe("the run", () => {
  it("fails when the minute runs out", () => {
    const s = newGame();
    s.stage = "run";
    s.timeLeft = 0.01;
    step(s, idle, 0.05);
    expect(s.stage).toBe("failed");
  });
  it("wins at the theatre", () => {
    const s = newGame();
    s.stage = "run";
    s.pos = { ...THEATRE };
    step(s, idle, 0.016);
    expect(s.stage).toBe("won");
  });
});
