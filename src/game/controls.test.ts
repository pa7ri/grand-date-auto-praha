import { describe, expect, it } from "vitest";
import { joystickInput, radarOffset } from "./controls";
import { Vector3 } from "three";

describe("analog joystick", () => {
  it("ignores thumb jitter and increases speed continuously up to full sprint", () => {
    expect(joystickInput(2, -2, 50)).toEqual({ fwd: 0, turn: 0, sprint: false });
    const gentle = joystickInput(0, -20, 50);
    const full = joystickInput(0, -50, 50);
    expect(gentle.fwd).toBeGreaterThan(0);
    expect(gentle.fwd).toBeLessThan(full.fwd);
    expect(full).toEqual({ fwd: 1, turn: -0, sprint: true });
    expect(joystickInput(0, -200, 50)).toEqual(full);
  });
  it("steers both directions while advancing and supports slower reverse", () => {
    const right = joystickInput(40, -40, 50);
    expect(right.fwd).toBeGreaterThan(0);
    expect(right.turn).toBeLessThan(0);
    expect(joystickInput(-40, -40, 50).turn).toBeGreaterThan(0);
    expect(joystickInput(0, 50, 50)).toEqual({ fwd: -0.6, turn: -0, sprint: false });
  });
});

describe("radar follows the camera", () => {
  it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.73])(
    "projects screen-right and forward correctly at heading %s",
    (heading) => {
      const forward = new Vector3(Math.sin(heading), 0, Math.cos(heading));
      // Camera screen-right is its look direction crossed with world-up.
      const right = forward.clone().cross(new Vector3(0, 1, 0));
      const origin = { x: 8, z: -12 };
      const target = {
        x: origin.x + right.x * 10 + forward.x * 20,
        z: origin.z + right.z * 10 + forward.z * 20,
      };
      const offset = radarOffset(origin, target, heading);
      expect(offset.x).toBeCloseTo(10);
      expect(offset.y).toBeCloseTo(-20);
    },
  );
});
