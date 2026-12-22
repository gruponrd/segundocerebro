import { money } from "@/lib/planningTools";
import { cn } from "@/lib/utils";

export interface MoneyBarItem { label: string; value: number; color: string; kind: "surplus" | "expense" }

/** A renda do mês é uma barra só, fatiada pelos gastos e pela sobra. No déficit, o traço marca até onde a renda cobre. */
export function MoneyBar({ items, income, outflow }: { items: MoneyBarItem[]; income: number; outflow: number }) {
  const basis = Math.max(income, outflow, 0.01);
  return <section className="barra-box" aria-labelledby="barra-title">
    <div className="barra-head">
      <h2 id="barra-title">Para onde vai o dinheiro</h2>
      <p>{outflow > income ? <>A renda cobre {money(income)}. <strong>Faltam {money(outflow - income)}</strong></> : <>Renda de {money(income)}</>}</p>
    </div>
    <div className="barra" aria-hidden>
      <div>{items.map(item => <i key={item.label} style={{ flexGrow: item.value, background: item.color }} />)}</div>
      {outflow > income && <b style={{ left: `${income / basis * 100}%` }} />}
    </div>
    <ul className="barra-list">
      {items.map(item => <li key={item.label} className={cn(item.kind === "surplus" && "is-surplus")}>
        <i style={{ background: item.color }} aria-hidden /><span>{item.label}</span><strong>{money(item.value)}</strong><small>{Math.round(item.value / basis * 100)}%</small>
      </li>)}
    </ul>
  </section>;
}
