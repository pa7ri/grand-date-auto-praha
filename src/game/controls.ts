import type { Input, Vec } from "./logic";

/** Thumb displacement: up walks forward, left/right steer, outer edge runs. */
export function joystickInput(x: number, y: number, radius: number): Input {
  const length = Math.hypot(x, y);
  const strength = Math.min(length / radius, 1);
  const deadZone = 0.12;
  if (strength <= deadZone) return { fwd: 0, turn: 0, sprint: false };
  const amount = (strength - deadZone) / (1 - deadZone);
  const forward = (-y / length) * amount;
  return {
    fwd: forward < 0 ? forward * 0.6 : forward,
    turn: (-x / length) * amount,
    sprint: forward > 0,
  };
}

/** Follow-camera coordinates: screen-right is (-cos heading, sin heading). */
export function radarOffset(position: Vec, target: Vec, heading: number) {
  const dx = target.x - position.x;
  const dz = target.z - position.z;
  return {
    x: -dx * Math.cos(heading) + dz * Math.sin(heading),
    y: -dx * Math.sin(heading) - dz * Math.cos(heading),
  };
}
