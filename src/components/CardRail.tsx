import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Distância entre um cartão e o próximo e quantas posições a fila tem até o fim. */
function measure(rail: HTMLElement) {
  const [first, second] = Array.from(rail.children) as HTMLElement[];
  const step = first && second ? second.offsetLeft - first.offsetLeft : 0;
  const end = rail.scrollWidth - rail.clientWidth;
  if (step <= 0 || end <= 2) return { step: 0, end: 0, steps: 0, visible: 1 };
  return { step, end, steps: Math.max(1, Math.ceil((end - 2) / step)), visible: Math.max(1, Math.floor(rail.clientWidth / step)) };
}

/**
 * Fila de cartões que rola para o lado. No celular ela é arrastada com o dedo; com mouse, setas e um
 * slider levam a todos os cartões. Os controles só aparecem quando há cartões fora da tela.
 */
export function CardRail({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const railRef = useRef<HTMLDivElement>(null);
  /* Posição pedida por uma seta ou pelo slider, até a rolagem chegar lá. */
  const target = useRef<number | null>(null);
  const settle = useRef<number>();
  const [state, setState] = useState({ steps: 0, position: 0 });

  const sync = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const { step, end, steps } = measure(rail);
    const scrolled = steps === 0 ? 0 : rail.scrollLeft >= end - 2 ? steps : Math.min(steps, Math.round(rail.scrollLeft / step));
    const position = Math.min(steps, target.current ?? scrolled);
    setState(current => current.steps === steps && current.position === position ? current : { steps, position });
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const onScroll = () => {
      sync();
      window.clearTimeout(settle.current);
      settle.current = window.setTimeout(() => { target.current = null; sync(); }, 160);
    };
    sync();
    rail.addEventListener("scroll", onScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    observer?.observe(rail);
    return () => { rail.removeEventListener("scroll", onScroll); observer?.disconnect(); window.clearTimeout(settle.current); };
  }, [sync, count]);

  const goTo = (position: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const { step, end, steps } = measure(rail);
    const next = Math.max(0, Math.min(steps, position));
    target.current = next;
    setState({ steps, position: next });
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    rail.scrollTo({ left: Math.min(end, next * step), behavior: calm ? "auto" : "smooth" });
  };
  const page = (direction: 1 | -1) => {
    if (railRef.current) goTo(state.position + direction * measure(railRef.current).visible);
  };
  const { steps, position } = state;

  return <>
    <div className="cz-row-head cz-rail-head">
      <h2>{title}</h2>
      <div className="cz-rail-nav">
        <span>{count} {count === 1 ? "cartão" : "cartões"}</span>
        {steps > 0 && <div className="cz-rail-arrows">
          <button type="button" aria-label="Cartões anteriores" disabled={position === 0} onClick={() => page(-1)}><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" aria-label="Próximos cartões" disabled={position === steps} onClick={() => page(1)}><ChevronRight size={20} aria-hidden /></button>
        </div>}
      </div>
    </div>
    <div ref={railRef} className="cz-cards" role="list">{children}</div>
    {steps > 0 && <input type="range" className="cz-rail-slider" min={0} max={steps} step={1} value={position}
      aria-label="Percorrer os cartões" aria-valuetext={position === steps ? "Fim da fila" : `A partir do cartão ${position + 1} de ${count}`}
      onChange={event => goTo(Number(event.target.value))} />}
  </>;
}
