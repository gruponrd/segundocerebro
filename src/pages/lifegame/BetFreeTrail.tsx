import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Flag, LocateFixed, LockKeyhole, ShieldAlert, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLifeGameState } from "@/hooks/useLifeGameState";
import { journeyDateLabel, journeyDays } from "@/lib/lifeGameDates";
import { TRAIL_STOPS, trailDateLabel, trailProgress } from "@/lib/betFreeTrail";
import "./lifegame.css";
import "./trail.css";

/* Geometria da trilha: o nó 0 é o início; os nós seguintes são os marcos, em zigue-zague. */
const ROW = 116;
const TOP = 44;
const xOf = (node: number) => (node % 2 === 0 ? 24 : 76);
const yOf = (node: number) => TOP + node * ROW;
const curve = (node: number) => {
  const x0 = xOf(node), y0 = yOf(node), x1 = xOf(node + 1), y1 = yOf(node + 1);
  return { x0, y0, c1x: x0, c1y: y0 + ROW / 2, c2x: x1, c2y: y1 - ROW / 2, x1, y1 };
};
const segmentPath = (node: number) => {
  const c = curve(node);
  return `M ${c.x0} ${c.y0} C ${c.c1x} ${c.c1y}, ${c.c2x} ${c.c2y}, ${c.x1} ${c.y1}`;
};
function pointOn(node: number, t: number) {
  const c = curve(node), u = 1 - t;
  const at = (a: number, b: number, d: number, e: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * e;
  return { x: at(c.x0, c.c1x, c.c2x, c.x1), y: at(c.y0, c.c1y, c.c2y, c.y1) };
}
/** Primeira parte da curva, até t (de Casteljau): o trecho já andado entre dois marcos. */
function partialPath(node: number, t: number) {
  const c = curve(node);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const p01 = [lerp(c.x0, c.c1x), lerp(c.y0, c.c1y)], p12 = [lerp(c.c1x, c.c2x), lerp(c.c1y, c.c2y)], p23 = [lerp(c.c2x, c.x1), lerp(c.c2y, c.y1)];
  const p012 = [p01[0] + (p12[0] - p01[0]) * t, p01[1] + (p12[1] - p01[1]) * t], p123 = [p12[0] + (p23[0] - p12[0]) * t, p12[1] + (p23[1] - p12[1]) * t];
  const end = pointOn(node, t);
  return `M ${c.x0} ${c.y0} C ${p01[0]} ${p01[1]}, ${p012[0]} ${p012[1]}, ${end.x} ${end.y}`;
}
const dayWord = (n: number) => (n === 1 ? "dia" : "dias");

export default function BetFreeTrail() {
  const { user } = useAuth();
  /* Só leitura: a data de início e o recorde vêm da jornada do LifeGame; esta tela não grava nada. */
  const [journey] = useLifeGameState(user?.id ?? "");
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState<number | null>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  /* No celular, o detalhe abre logo abaixo do marco tocado; ao trocar de marco, ele acompanha. */
  useEffect(() => {
    if (selected !== null && calloutRef.current?.offsetParent) calloutRef.current.scrollIntoView({ block: "nearest" });
  }, [selected]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);

  const heading = <div className="life-missions-heading">
    <h1>Trilha sem apostas</h1>
    <div className="life-trail-links">
      <Link to="/lifegame"><ArrowLeft size={16} aria-hidden /> Missões</Link>
      <Link to="/lifegame/jornada">Minha jornada</Link>
    </div>
  </div>;

  if (!journey.startDate) {
    return <main className="life-missions life-trail-page">
      {heading}
      <section className="life-trail-empty">
        <Flag size={28} aria-hidden />
        <h2>A trilha começa no dia em que você parou de apostar</h2>
        <p>Informe a data em Minha jornada. A trilha usa essa mesma data para mostrar cada marco do período sem apostas.</p>
        <Link to="/lifegame/jornada" className="life-primary">Informar quando parei</Link>
      </section>
    </main>;
  }

  const startDate = journey.startDate;
  const days = journeyDays(startDate, now);
  const trail = trailProgress(days, startDate);
  const total = TRAIL_STOPS.length;
  const current = selected ?? (trail.next ? trail.next.index : total - 1);
  const stop = trail.stops[current];
  const marker = trail.segmentIndex >= total ? { x: xOf(total), y: yOf(total) } : pointOn(trail.segmentIndex, trail.segmentProgress);
  const height = yOf(total) + TOP;
  const detail = (headingId: string) => <>
      <p className="life-trail-eyebrow">Marco {current + 1} de {total} · dia {stop.day}</p>
      <h2 id={headingId}>{stop.title}</h2>
      <p className={`life-trail-status is-${stop.status}`}>
        {stop.status === "reached" ? <>Alcançado em {trailDateLabel(stop.date)}</>
          : stop.status === "next" ? <>Faltam {stop.daysLeft} {dayWord(stop.daysLeft)} · chega em {trailDateLabel(stop.date)}</>
            : <>Chega em {trailDateLabel(stop.date)}, daqui a {stop.daysLeft} dias</>}
      </p>
      {stop.status === "next" && <progress className="life-trail-progress" max={1} value={trail.segmentProgress} aria-label="Caminho até este marco" />}
      <p className="life-trail-text">{stop.detail}</p>
      {stop.watch && <div className="life-trail-watch-box"><ShieldAlert size={16} aria-hidden /><p><strong>Fique atento:</strong> {stop.watch}</p></div>}
      <div className="life-trail-nav">
        <button type="button" className="life-secondary" disabled={current === 0} onClick={() => setSelected(current - 1)}><ChevronLeft size={16} aria-hidden /> Anterior</button>
        <button type="button" className="life-secondary" disabled={current === total - 1} onClick={() => setSelected(current + 1)}>Próximo <ChevronRight size={16} aria-hidden /></button>
      </div>
  </>;
  const goToMarker = () => markerRef.current?.scrollIntoView({ block: "center" });

  return <main className="life-missions life-trail-page">
    {heading}
    <section className="life-trail-summary" aria-label="Resumo do período sem apostas">
      <div><strong className="life-trail-days">{days}</strong><span>{dayWord(days)} sem apostar</span></div>
      <dl>
        <div><dt>Desde</dt><dd>{journeyDateLabel(startDate)}</dd></div>
        <div><dt>Marcos</dt><dd>{trail.reached} de {total}</dd></div>
        <div><dt>Recorde</dt><dd>{Math.max(journey.bestStreakDays, days)} {dayWord(Math.max(journey.bestStreakDays, days))}</dd></div>
      </dl>
      <p>{trail.next ? <>Próximo marco: <strong>{trail.next.title}</strong>, em {trail.next.daysLeft} {dayWord(trail.next.daysLeft)} ({trailDateLabel(trail.next.date)}).</> : <>Você chegou ao fim da trilha: um ano sem apostar.</>}</p>
    </section>

    <div className="life-trail-layout">
      <section className="life-trail-map" aria-labelledby="life-trail-map-title">
        <header className="life-panel-heading">
          <div><h2 id="life-trail-map-title">O caminho</h2><p>Toque em um marco para ver o que ele significa e quando chega.</p></div>
          <button type="button" className="life-secondary" onClick={goToMarker}><LocateFixed size={16} aria-hidden /> Onde estou</button>
        </header>
        <div className={`life-trail-canvas${selected !== null && selected >= total - 2 ? " has-end-callout" : ""}`} style={{ height }}>
          <svg className="life-trail-svg" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
            {TRAIL_STOPS.map((_, node) => <path key={`base-${node}`} d={segmentPath(node)} className="life-trail-road" vectorEffect="non-scaling-stroke" />)}
            {TRAIL_STOPS.map((_, node) => node < trail.segmentIndex
              ? <path key={`walk-${node}`} d={segmentPath(node)} className="life-trail-walked" vectorEffect="non-scaling-stroke" />
              : node === trail.segmentIndex && trail.segmentProgress > 0
                ? <path key={`walk-${node}`} d={partialPath(node, trail.segmentProgress)} className="life-trail-walked" vectorEffect="non-scaling-stroke" />
                : null)}
          </svg>
          <div className="life-trail-node is-start" style={{ left: `${xOf(0)}%`, top: yOf(0) }}>
            <span className="life-trail-dot"><Flag size={16} aria-hidden /></span>
            <span className="life-trail-label is-right"><strong>Início</strong><small>{journeyDateLabel(startDate)}</small></span>
          </div>
          {trail.stops.map(item => {
            const node = item.index + 1;
            const side = xOf(node) < 50 ? "is-right" : "is-left";
            const state = item.status === "reached" ? "Feito" : item.status === "next" ? `Faltam ${item.daysLeft} ${dayWord(item.daysLeft)}` : `Dia ${item.day}`;
            return <div key={item.day} className={`life-trail-node is-${item.status}${item.index === current ? " is-selected" : ""}`} style={{ left: `${xOf(node)}%`, top: yOf(node) }}>
              <button type="button" className="life-trail-dot" aria-pressed={item.index === current} onClick={() => setSelected(item.index)}
                aria-label={`${item.title}, dia ${item.day}: ${item.status === "reached" ? "alcançado" : item.status === "next" ? `próximo marco, faltam ${item.daysLeft} ${dayWord(item.daysLeft)}` : "à frente"}`}>
                {item.status === "reached" ? <Check size={18} aria-hidden /> : item.status === "next" ? <span aria-hidden>{item.day}</span> : <LockKeyhole size={15} aria-hidden />}
                {item.watch && <i className="life-trail-watch" aria-hidden><ShieldAlert size={11} /></i>}
              </button>
              <button type="button" tabIndex={-1} aria-hidden className={`life-trail-label ${side}`} onClick={() => setSelected(item.index)}>
                <strong>{item.title}</strong><small>{state}</small>
              </button>
            </div>;
          })}
          {selected !== null && <div ref={calloutRef} className="life-trail-callout" style={{ top: yOf(current + 1) + 32 }} aria-live="polite" aria-labelledby="life-trail-callout-title">
            <button type="button" className="life-trail-close" aria-label="Fechar detalhes do marco" onClick={() => setSelected(null)}><X size={18} aria-hidden /></button>
            {detail("life-trail-callout-title")}
          </div>}
          <div ref={markerRef} className="life-trail-marker" style={{ left: `${marker.x}%`, top: marker.y }} aria-hidden="true"><span>Você</span></div>
        </div>
      </section>

      <aside className="life-trail-detail" aria-live="polite" aria-labelledby="life-trail-detail-title">
        {detail("life-trail-detail-title")}
      </aside>
    </div>

    <p className="life-storage-note">Os dias contam a partir da data informada em Minha jornada, no horário de Brasília. Para ajustar a data ou recomeçar depois de uma recaída, use Minha jornada: recaídas fazem parte, e o recorde fica salvo. Se a vontade apertar, converse com alguém. O CVV atende de graça pelo 188, 24 horas, e os Jogadores Anônimos têm reuniões gratuitas.</p>
  </main>;
}
