import { useEffect, useRef, useState, type PointerEvent } from "react";
import { joystickInput } from "./controls";
import type { Input } from "./logic";

export default function Joystick({ onChange }: { onChange: (input: Input) => void }) {
  const pointer = useRef<number | null>(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  function reset() {
    pointer.current = null;
    setActive(false);
    setThumb({ x: 0, y: 0 });
    onChange({ fwd: 0, turn: 0, sprint: false });
  }

  useEffect(() => {
    const clear = () => reset();
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      onChange({ fwd: 0, turn: 0, sprint: false });
    };
    // The parent callback writes to refs and does not capture changing state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const radius = bounds.width * 0.32;
    const x = e.clientX - bounds.left - bounds.width / 2;
    const y = e.clientY - bounds.top - bounds.height / 2;
    const scale = Math.min(1, radius / (Math.hypot(x, y) || 1));
    setThumb({ x: x * scale, y: y * scale });
    onChange(joystickInput(x, y, radius));
  }

  return (
    <div className="touch-controls">
      <div
        className={`joystick ${active ? "joystick-active" : ""}`}
        role="group"
        aria-label="Joystick de movimiento: arriba para avanzar, lados para girar, abajo para retroceder"
        onPointerDown={(e) => {
          if (pointer.current !== null || e.button !== 0) return;
          e.preventDefault();
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          setActive(true);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (pointer.current === e.pointerId) reset();
        }}
        onPointerCancel={(e) => {
          if (pointer.current === e.pointerId) reset();
        }}
        onLostPointerCapture={(e) => {
          if (pointer.current === e.pointerId) reset();
        }}
      >
        <span className="joystick-direction joystick-up" aria-hidden="true">
          ▲
        </span>
        <span className="joystick-direction joystick-left" aria-hidden="true">
          ‹
        </span>
        <span className="joystick-direction joystick-right" aria-hidden="true">
          ›
        </span>
        <span className="joystick-direction joystick-down" aria-hidden="true">
          ▼
        </span>
        <span
          className="joystick-thumb"
          style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
          aria-hidden="true"
        />
      </div>
      <p className="joystick-help">Desliza para caminar · más lejos para correr</p>
    </div>
  );
}
