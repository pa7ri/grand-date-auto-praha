import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CoffeeMinigame from "./CoffeeMinigame";
import { COFFEE_STEPS } from "./logic";

afterEach(cleanup);

describe("flat white workshop", () => {
  it("keeps progress after a mistake, offers a hint, and serves only a finished drink", () => {
    const finish = vi.fn();
    function Workshop() {
      const [completed, setCompleted] = useState(0);
      return (
        <CoffeeMinigame
          completed={completed}
          onProgress={setCompleted}
          onFinish={finish}
          onClose={() => {}}
        />
      );
    }
    render(<Workshop />);
    expect(screen.queryByRole("button", { name: /Servir/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: COFFEE_STEPS[0]! }));
    fireEvent.click(screen.getByRole("button", { name: COFFEE_STEPS[4]! }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("status")).toHaveTextContent("Tu progreso está guardado");
    fireEvent.click(screen.getByRole("button", { name: /Dame una pista/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Prensa el café");
    fireEvent.click(screen.getByRole("button", { name: /Deshacer/ }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    for (const step of COFFEE_STEPS) fireEvent.click(screen.getByRole("button", { name: step }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "6");
    expect(finish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Servir/ }));
    expect(finish).toHaveBeenCalledOnce();
  });
});
