import { useState } from "react";
import {
  Coffee,
  Bean,
  CircleArrowDown,
  LockKeyhole,
  Milk,
  Leaf,
  Lightbulb,
  Check,
  Undo2,
} from "lucide-react";
import { advanceCoffeeStep, COFFEE_STEPS } from "./logic";
import { BARISTA_INTRO, COFFEE_FEEDBACK, COFFEE_HINTS, COFFEE_WRONG } from "./config";

const TOOLS = [Bean, CircleArrowDown, LockKeyhole, Coffee, Milk, Leaf];
const LABELS = [
  "Moler granos",
  "Prensar café",
  "Colocar filtro",
  "Extraer espresso",
  "Espumar leche",
  "Dibujar hojita",
];

export default function CoffeeMinigame({
  completed,
  onProgress,
  onFinish,
  onClose,
}: {
  completed: number;
  onProgress: (completed: number) => void;
  onFinish: () => void;
  onClose: () => void;
}) {
  const [order] = useState(() => {
    const shuffled = COFFEE_STEPS.map((_, i) => i);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return shuffled;
  });
  const [feedback, setFeedback] = useState(
    completed > 0 ? COFFEE_FEEDBACK[completed - 1]! : "Elige un utensilio para empezar.",
  );
  const [mistake, setMistake] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const done = completed === COFFEE_STEPS.length;

  function choose(index: number) {
    const next = advanceCoffeeStep(completed, index);
    if (next === completed) {
      setMistake(index);
      setFeedback(COFFEE_WRONG);
      return;
    }
    onProgress(next);
    setMistake(null);
    setHint(false);
    setFeedback(COFFEE_FEEDBACK[index]!);
  }

  return (
    <div className="coffee-workshop">
      <details className="coffee-barista">
        <summary>Un consejo de Lukáš</summary>
        <p>{BARISTA_INTRO}</p>
      </details>
      <div className="coffee-preview">
        <div className={`coffee-cup coffee-stage-${completed}`} aria-hidden="true">
          <div className="coffee-liquid" />
          {done && <Leaf className="coffee-art" size={36} strokeWidth={1.5} />}
          <span className="coffee-cup-handle" />
        </div>
        <div className="coffee-preview-copy">
          <span className="coffee-eyebrow">TU FLAT WHITE</span>
          <strong>
            {done
              ? "¡Listo para servir!"
              : completed >= 5
                ? "Leche sedosa"
                : completed >= 4
                  ? "Espresso recién hecho"
                  : "De los granos a la taza"}
          </strong>
          <span>
            {completed} de {COFFEE_STEPS.length} pasos completados
          </span>
        </div>
      </div>
      <div
        className="coffee-progress"
        role="progressbar"
        aria-label="Preparación del flat white"
        aria-valuemin={0}
        aria-valuemax={6}
        aria-valuenow={completed}
      >
        {COFFEE_STEPS.map((label, i) => (
          <span key={label} className={i < completed ? "is-complete" : ""} />
        ))}
      </div>
      <p
        className={`coffee-feedback ${mistake !== null ? "is-mistake" : ""}`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {hint && !done ? COFFEE_HINTS[completed] : feedback}
      </p>
      <div className="coffee-tools" aria-label="Utensilios para preparar el café">
        {order.map((index) => {
          const Icon = TOOLS[index]!;
          const finished = index < completed;
          return (
            <button
              key={index}
              type="button"
              className={`coffee-tool ${finished ? "is-complete" : ""} ${mistake === index ? "is-mistake" : ""} ${hint && index === completed ? "is-hinted" : ""}`}
              disabled={finished || done}
              onClick={() => choose(index)}
              aria-label={`${COFFEE_STEPS[index]}${finished ? ": completado" : ""}`}
            >
              <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
              <span>{LABELS[index]}</span>
              {finished && <Check className="coffee-tool-check" size={16} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {done ? (
        <button type="button" className="hud-cta coffee-serve" onClick={onFinish}>
          Servir el flat white ☕
        </button>
      ) : (
        <div className="coffee-secondary-actions">
          <button
            type="button"
            onClick={() => {
              setHint(true);
              setMistake(null);
            }}
          >
            <Lightbulb size={17} aria-hidden="true" /> Dame una pista
          </button>
          <button
            type="button"
            disabled={completed === 0}
            onClick={() => {
              onProgress(completed - 1);
              setMistake(null);
              setHint(false);
              setFeedback("Paso deshecho. Puedes intentarlo de nuevo.");
            }}
          >
            <Undo2 size={17} aria-hidden="true" /> Deshacer
          </button>
        </div>
      )}
      <button type="button" className="coffee-close" onClick={onClose}>
        {done ? "Cerrar" : "Volver a la tienda · progreso guardado"}
      </button>
    </div>
  );
}
