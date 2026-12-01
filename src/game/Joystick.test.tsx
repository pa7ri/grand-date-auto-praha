import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Joystick from "./Joystick";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function pointer(target: HTMLElement, type: string, id: number, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperty(event, "pointerId", { value: id });
  fireEvent(target, event);
}

describe("touch joystick lifecycle", () => {
  it("captures the thumb, ignores other fingers, and stops on cancellation", () => {
    const change = vi.fn();
    render(<Joystick onChange={change} />);
    const stick = screen.getByRole("group", { name: /Joystick/ });
    const capture = vi.fn();
    Object.defineProperty(stick, "setPointerCapture", { value: capture });
    vi.spyOn(stick, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      width: 144,
      height: 144,
      top: 0,
      left: 0,
      right: 144,
      bottom: 144,
      toJSON: () => ({}),
    });
    pointer(stick, "pointerdown", 1, 72, 25);
    expect(capture).toHaveBeenCalledWith(1);
    expect(change).toHaveBeenLastCalledWith({ fwd: 1, turn: -0, sprint: true });
    const calls = change.mock.calls.length;
    pointer(stick, "pointerdown", 2, 20, 72);
    pointer(stick, "pointerup", 2, 20, 72);
    expect(change).toHaveBeenCalledTimes(calls);
    pointer(stick, "pointermove", 1, 200, 20);
    expect(change.mock.lastCall?.[0].turn).toBeLessThan(0);
    pointer(stick, "pointercancel", 1, 200, 20);
    expect(change).toHaveBeenLastCalledWith({ fwd: 0, turn: 0, sprint: false });
  });

  it("clears movement when the window loses focus or the control unmounts", () => {
    const change = vi.fn();
    const { unmount } = render(<Joystick onChange={change} />);
    fireEvent(window, new Event("blur"));
    expect(change).toHaveBeenLastCalledWith({ fwd: 0, turn: 0, sprint: false });
    change.mockClear();
    unmount();
    expect(change).toHaveBeenCalledWith({ fwd: 0, turn: 0, sprint: false });
  });
});
