import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardRail } from "@/components/CardRail";

/* O jsdom não calcula layout: cada cartão ocupa 300 px e a janela da fila mostra três. */
const STEP = 300;
const WINDOW = 900;
const originals = new Map<string, PropertyDescriptor | undefined>();
const define = (name: string, get: (this: HTMLElement) => number) => {
  originals.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
};

beforeEach(() => {
  define("offsetLeft", function () { return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * STEP : 0; });
  define("clientWidth", () => WINDOW);
  define("scrollWidth", function () { return Math.max(WINDOW, this.children.length * STEP); });
  HTMLElement.prototype.scrollTo = vi.fn(function (this: HTMLElement, options?: ScrollToOptions | number) {
    if (typeof options === "object") this.scrollLeft = options.left ?? 0;
    fireEvent.scroll(this);
  }) as typeof HTMLElement.prototype.scrollTo;
});
afterEach(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  originals.clear();
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollTo;
});

const rail = (count: number) => render(<CardRail title="Meus cartões" count={count}>
  {Array.from({ length: count }, (_, index) => <div role="listitem" key={index}>Cartão {index + 1}</div>)}
</CardRail>);

describe("CardRail", () => {
  it("não mostra setas nem slider quando todos os cartões cabem na tela", () => {
    rail(3);
    expect(screen.getByText("3 cartões")).toBeInTheDocument();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("as setas andam uma tela por vez até o último cartão e voltam", () => {
    rail(8);
    const next = screen.getByRole("button", { name: "Próximos cartões" });
    const previous = screen.getByRole("button", { name: "Cartões anteriores" });
    expect(previous).toBeDisabled();
    fireEvent.click(next);
    expect(screen.getByRole("slider")).toHaveValue("3");
    fireEvent.click(next);
    expect(screen.getByRole("list").scrollLeft).toBe(8 * STEP - WINDOW);
    expect(next).toBeDisabled();
    fireEvent.click(previous);
    expect(screen.getByRole("slider")).toHaveValue("2");
  });

  it("o slider leva a qualquer ponto da fila e acompanha a rolagem feita na mão", () => {
    vi.useFakeTimers();
    try {
      rail(8);
      const slider = screen.getByRole("slider");
      expect(slider).toHaveAttribute("max", "5");
      fireEvent.change(slider, { target: { value: "5" } });
      expect(screen.getByRole("list").scrollLeft).toBe(1500);
      expect(slider).toHaveAttribute("aria-valuetext", "Fim da fila");
      act(() => { vi.advanceTimersByTime(200); });
      const list = screen.getByRole("list");
      list.scrollLeft = STEP;
      fireEvent.scroll(list);
      expect(slider).toHaveValue("1");
    } finally {
      vi.useRealTimers();
    }
  });
});
