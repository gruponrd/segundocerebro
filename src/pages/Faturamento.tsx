import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Pencil, Target, TrendingUp } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { money } from "@/lib/planningTools";
import { cashflowPeriod } from "@/lib/cashflowMonths";
import { saoPauloPeriod } from "@/lib/debtActionPlan";
import { annualGoalsForYear, INCOME_MONTHS } from "@/lib/annualIncome";
import { incomeGoalSummary, splitAnnualGoal } from "@/lib/incomeGoal";
import { smoothPath } from "@/lib/smoothPath";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import "@/styles/pages/cards-preview.css";
import "@/styles/pages/revenue.css";

/** Mesma linguagem da seção Cartões: destaque verde-limão, pílulas, gráfico em curva e lista clara. */
const ACCENT = "#c6f16d";
const ACCENT_INK = "#0b0d0a";
const SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Valor com R$ e centavos menores, como em Cartões. */
function Money({ value, className }: { value: number; className?: string }) {
  const [int, dec] = Math.abs(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(",");
  return <span className={cn("cz-money", className)}>
    <span className="sr-only">{money(value)}</span>
    <span aria-hidden><small>{value < 0 ? "−" : ""}R$</small>{int}<small>,{dec}</small></span>
  </span>;
}

function parseAmount(value: string): number | null {
  const clean = value.trim().replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "");
  if (!clean) return 0;
  if (!/^\d+(?:,\d{1,2}|\.\d{1,2})?$/.test(clean)) return null;
  const amount = Number(clean.replace(",", "."));
  return Number.isFinite(amount) && amount <= 999999999 ? amount : null;
}
const toInput = (value: number) => value ? value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
const lower = (text: string) => text.toLocaleLowerCase("pt-BR");

export default function FaturamentoPage() {
  const store = useFinanceStore();
  const nowPeriod = saoPauloPeriod();
  const currentYear = Math.floor(nowPeriod / 12);
  const firstYear = Math.min(currentYear, ...store.cashflowMonths.map(month => month.year).filter(Number.isInteger));
  const [year, setYear] = useState(() => Math.max(2027, currentYear));
  const saved = store.annualIncomeGoals[String(year)];
  const summary = useMemo(() => incomeGoalSummary(store.cashflowMonths, year, saved, nowPeriod), [store.cashflowMonths, year, saved, nowPeriod]);
  const canEdit = store.cloudReady && store.syncStatus !== "conflict" && !store.localRecoveryAvailable;
  const hasGoal = summary.status !== "sem-meta";
  const yearStarted = year * 12 <= nowPeriod;
  const yearOver = (year + 1) * 12 <= nowPeriod;
  const lastClosed = summary.months.filter(row => row.isPast).at(-1);

  // Meta: valor do ano (dividido em 12) ou mês a mês.
  const [quickGoal, setQuickGoal] = useState("");
  const [quickError, setQuickError] = useState("");
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"annual" | "monthly">("annual");
  const [annualDraft, setAnnualDraft] = useState("");
  const [monthlyDraft, setMonthlyDraft] = useState<string[]>([]);
  const [error, setError] = useState("");
  const saveQuick = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseAmount(quickGoal);
    if (amount === null || amount <= 0) { setQuickError("Informe um valor em reais, como 60.000 ou 60000,00."); return; }
    store.setAnnualIncomeGoal(year, splitAnnualGoal(amount));
    setQuickGoal(""); setQuickError("");
  };
  const startEditing = () => {
    const goals = annualGoalsForYear(saved);
    setMode(goals.every(value => Math.abs(value - goals[0]) < 0.02) ? "annual" : "monthly");
    setAnnualDraft(toInput(summary.goal));
    setMonthlyDraft(goals.map(toInput));
    setError(""); setOpen(true);
  };
  const saveDialog = () => {
    if (mode === "annual") {
      const amount = parseAmount(annualDraft);
      if (amount === null) { setError("Informe um valor em reais, com até duas casas decimais."); return; }
      store.setAnnualIncomeGoal(year, splitAnnualGoal(amount));
    } else {
      const parsed = monthlyDraft.map(parseAmount);
      if (parsed.some(value => value === null)) { setError("Confira os meses: use valores em reais, com até duas casas decimais."); return; }
      store.setAnnualIncomeGoal(year, parsed as number[]);
    }
    setOpen(false);
  };

  // Gráfico: projeção (curva) e meta (tracejada), acumuladas ou por mês.
  const [chartMode, setChartMode] = useState<"acumulado" | "mensal">("acumulado");
  const defaultMonth = yearOver ? 11 : yearStarted ? nowPeriod - year * 12 : 0;
  const [picked, setPicked] = useState<number | null>(null);
  const selectedIndex = picked ?? defaultMonth;
  const series = useMemo(() => {
    let projected = 0, goal = 0;
    return summary.months.map(row => {
      projected += row.projected; goal += row.goal;
      return chartMode === "acumulado" ? { projected, goal } : { projected: row.projected, goal: row.goal };
    });
  }, [summary.months, chartMode]);
  const W = 640, H = 210, padX = 24, top = 44, bottom = 26;
  const max = Math.max(1, ...series.flatMap(point => [point.projected, point.goal])) * 1.15;
  const yOf = (value: number) => top + (1 - value / max) * (H - top - bottom);
  const xOf = (index: number) => padX + index * (W - padX * 2) / 11;
  const projectedPoints = series.map((point, index) => ({ x: xOf(index), y: yOf(point.projected) }));
  const line = smoothPath(projectedPoints);
  const area = line && `${line} L${xOf(11)},${H - bottom} L${xOf(0)},${H - bottom} Z`;
  const goalLine = hasGoal ? series.map((point, index) => `${index ? "L" : "M"}${xOf(index)},${yOf(point.goal)}`).join(" ") : "";
  const sel = projectedPoints[selectedIndex];
  const selectedRow = summary.months[selectedIndex];
  const selectedValue = series[selectedIndex].projected;

  // Entradas a confirmar: lançadas no ano, até o mês atual, ainda não recebidas.
  const toConfirm = useMemo(() => store.cashflowMonths.flatMap((month, monthIdx) => {
    const period = cashflowPeriod(month);
    if (period === undefined || month.year !== year || period > nowPeriod) return [];
    return month.incomes.flatMap((item, itemIdx) => item.paid === true ? [] : [{ monthIdx, itemIdx, period, label: item.label, amount: item.amount, late: period < nowPeriod }]);
  }).sort((a, b) => a.period - b.period), [store.cashflowMonths, year, nowPeriod]);

  // Régua: confirmado + lançado + estimado sobre o maior entre meta e projeção.
  const scale = Math.max(summary.goal, summary.projected, 1);
  const pct = (value: number) => `${value / scale * 100}%`;

  return <>
    <header className="sc-section-head"><h1>Faturamento</h1></header>
    <div className="cz-page rv-page" style={{ "--cz-accent": ACCENT, "--cz-accent-ink": ACCENT_INK } as CSSProperties}>
      <section className="cz-hero" aria-labelledby="rv-total">
        {hasGoal ? <div className="rv-hero-main">
          <p id="rv-total" className="cz-eyebrow">Confirmado em {year}</p>
          <Money value={summary.confirmed} className="cz-total" />
          <p className="cz-sub">Meta {money(summary.goal)} · projeção {money(summary.projected)}</p>
          <div className="rv-ruler">
            <span className="rv-ruler-bar" role="img" aria-label={`Confirmado ${money(summary.confirmed)}, lançado ${money(summary.pending)}, estimado ${money(summary.estimated)}, meta ${money(summary.goal)}.`}>
              <i className="is-confirmed" style={{ width: pct(summary.confirmed) }} />
              <i className="is-pending" style={{ width: pct(summary.pending) }} />
              <i className="is-estimated" style={{ width: pct(summary.estimated) }} />
            </span>
            <span className="rv-ruler-goal" style={{ left: pct(summary.goal) }} aria-hidden />
            {yearStarted && !yearOver && summary.goalToDate > 0 && <span className="rv-ruler-today" style={{ left: pct(summary.goalToDate) }} title={`Esperado até ${lower(INCOME_MONTHS[lastClosed?.index ?? 0])}: ${money(summary.goalToDate)}`} aria-hidden />}
          </div>
          <div className="cz-split-rows rv-split-rows">
            <span><span className="cz-dot" aria-hidden />Confirmado<strong>{money(summary.confirmed)}</strong></span>
            <span><span className="cz-dot is-pending" aria-hidden />Lançado, a confirmar<strong>{money(summary.pending)}</strong></span>
            <span title="Meses sem entradas lançadas repetem suas entradas fixas (FIXO no Fluxo). Não é gravado."><span className="cz-dot is-estimated" aria-hidden />Estimado<strong>{money(summary.estimated)}</strong></span>
          </div>
        </div> : <form className="rv-hero-main rv-ask" onSubmit={saveQuick}>
          <p id="rv-total" className="cz-eyebrow">Meta de faturamento</p>
          <h2>Quanto você quer faturar em {year}?</h2>
          <p className="cz-sub">A meta é dividida em 12 meses iguais; dá para ajustar mês a mês depois.{summary.projected > 0 && <> Pelo que já está no Fluxo, {year} deve fechar em torno de <strong>{money(summary.projected)}</strong>.</>}</p>
          <div className="rv-ask-row">
            <label className="sr-only" htmlFor="rv-quick-goal">Meta de faturamento para {year}, em reais</label>
            <span className="rv-ask-field"><span aria-hidden>R$</span><Input id="rv-quick-goal" inputMode="decimal" autoComplete="off" placeholder="60.000,00" value={quickGoal} onChange={event => setQuickGoal(event.target.value)} aria-invalid={!!quickError} aria-describedby={quickError ? "rv-quick-error" : undefined} /></span>
            <button type="submit" className="rv-accent-pill" disabled={!canEdit}><Target size={16} aria-hidden />Definir meta</button>
          </div>
          {quickError && <p id="rv-quick-error" role="alert" className="rv-error">{quickError}</p>}
        </form>}

        <div className="cz-actions rv-actions">
          <div className="rv-year" role="group" aria-label="Ano">
            <button type="button" aria-label="Ano anterior" disabled={year <= firstYear} onClick={() => { setYear(year - 1); setPicked(null); }}><ChevronLeft size={16} aria-hidden /></button>
            <span>{year}</span>
            <button type="button" aria-label="Próximo ano" disabled={year >= 2100} onClick={() => { setYear(year + 1); setPicked(null); }}><ChevronRight size={16} aria-hidden /></button>
          </div>
          {hasGoal && <button type="button" onClick={startEditing} disabled={!canEdit}><Pencil size={16} aria-hidden /> Ajustar meta</button>}
          <Link to="/lancamentos" className="cz-pill-link"><ArrowUpRight size={16} aria-hidden /> Abrir o Fluxo</Link>
        </div>
      </section>

      <div className="cz-grid">
        <section className="cz-panel" aria-labelledby="rv-chart-title">
          <div className="cz-row-head"><h2 id="rv-chart-title">Faturamento por mês</h2></div>
          <div className="cz-filters" role="group" aria-label="Forma de ver">
            <button type="button" aria-pressed={chartMode === "acumulado"} onClick={() => setChartMode("acumulado")}>Acumulado no ano</button>
            <button type="button" aria-pressed={chartMode === "mensal"} onClick={() => setChartMode("mensal")}>Mês a mês</button>
          </div>
          <p className="cz-eyebrow">{chartMode === "acumulado" ? `Projeção até ${lower(INCOME_MONTHS[selectedIndex])}` : `Projeção de ${lower(INCOME_MONTHS[selectedIndex])}`}</p>
          <Money value={selectedValue} className="cz-month-total" />
          <p className="rv-month-detail">
            <span>confirmado <strong>{money(selectedRow.confirmed)}</strong></span>
            {selectedRow.pending > 0 && <span>lançado <strong>{money(selectedRow.pending)}</strong></span>}
            {selectedRow.estimated > 0 && <span>estimado <strong>{money(selectedRow.estimated)}</strong></span>}
            {hasGoal && <span>meta do mês <strong>{money(selectedRow.goal)}</strong></span>}
          </p>

          <div className="cz-chart">
            <div className="cz-plot">
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Projeção ${chartMode === "acumulado" ? "acumulada" : "mensal"} de ${year}: ${series.map((point, index) => `${SHORT[index]} ${money(point.projected)}`).join(", ")}`}>
                <defs>
                  <linearGradient id="rv-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--cz-accent)" stopOpacity="0.28" /><stop offset="1" stopColor="var(--cz-accent)" stopOpacity="0" /></linearGradient>
                  <linearGradient id="rv-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--cz-accent)" stopOpacity="0.32" /><stop offset="1" stopColor="var(--cz-accent)" stopOpacity="0" /></linearGradient>
                </defs>
                {sel && <rect x={sel.x - 14} y={top - 6} width={28} height={H - bottom - top + 6} rx={14} fill="url(#rv-beam)" />}
                <path d={area} fill="url(#rv-area)" />
                {goalLine && <path d={goalLine} fill="none" className="rv-goal-line" />}
                <path d={line} fill="none" stroke="var(--cz-accent)" strokeWidth={2.5} strokeLinecap="round" />
                {sel && <>
                  <circle cx={sel.x} cy={sel.y} r={7} fill="var(--cz-accent)" fillOpacity={0.25} />
                  <circle cx={sel.x} cy={sel.y} r={4} fill="var(--cz-accent)" stroke="hsl(var(--background))" strokeWidth={2} />
                </>}
              </svg>
              {/* Nas pontas do ano, o balão encosta para dentro em vez de sair do gráfico. */}
              {sel && <span className="cz-bubble" style={{ left: `${(sel.x / W) * 100}%`, top: `${(Math.max(0, sel.y - 34) / H) * 100}%`, transform: `translate(${selectedIndex <= 1 ? "-12%" : selectedIndex >= 10 ? "-88%" : "-50%"}, -2px)` }}>{money(selectedValue)}</span>}
            </div>
            <div className="cz-months rv-months">
              {SHORT.map((label, index) => <button type="button" key={label} aria-pressed={index === selectedIndex} onClick={() => setPicked(index)} className={cn(summary.months[index].isCurrent && "is-now")}>{label}</button>)}
            </div>
          </div>
          <p className="rv-chart-key" aria-hidden><i className="is-line" />projeção {hasGoal && <><i className="is-goal" />meta</>}</p>
          <details className="rv-table">
            <summary>Ver valores</summary>
            <table>
              <thead><tr><th scope="col">Mês</th><th scope="col">Meta</th><th scope="col">Confirmado</th><th scope="col">Lançado</th><th scope="col">Estimado</th></tr></thead>
              <tbody>{summary.months.map(row => <tr key={row.index}><th scope="row">{INCOME_MONTHS[row.index]}</th><td>{money(row.goal)}</td><td>{money(row.confirmed)}</td><td>{money(row.pending)}</td><td>{money(row.estimated)}</td></tr>)}</tbody>
            </table>
          </details>
        </section>

        <div className="cz-side">
          {hasGoal && <div className="cz-tiles">
            <div className="cz-tile"><span className="cz-tile-icon" aria-hidden><Target size={18} /></span>
              <Money value={summary.monthsLeft > 0 ? summary.neededPerMonth : summary.remainingToConfirm} />
              <small>{summary.remainingToConfirm === 0 ? "Meta confirmada" : summary.monthsLeft === 1 ? "Falta confirmar em dezembro" : summary.monthsLeft > 0 ? "Por mês, para bater a meta" : "Ficou faltando"}</small>
            </div>
            <div className="cz-tile"><span className="cz-tile-icon is-alt" aria-hidden><TrendingUp size={18} /></span>
              {yearStarted && summary.goalToDate > 0
                ? <><Money value={summary.confirmedToDate} /><small>Até {SHORT[lastClosed?.index ?? 0]}, de {money(summary.goalToDate)} esperados</small></>
                : <><Money value={summary.goal / 12} /><small>Meta média por mês</small></>}
            </div>
          </div>}

          {hasGoal && <div className={cn("cz-insight", summary.status === "acima" && "is-good")}>
            <span>
              <strong>{summary.status === "acima" ? `+${money(summary.projectedGap)}` : `Faltam ${money(-summary.projectedGap)}`}</strong>
              <small>{summary.status === "acima" ? `Pela projeção, ${year} passa da meta` : `Pela projeção, ${year} fecha abaixo da meta`}{summary.estimateBase ? `; meses vazios repetem ${money(summary.estimateBase.amount)} de entradas fixas` : ""}.</small>
            </span>
          </div>}

          <section className="cz-sheet" aria-labelledby="rv-confirm-title">
            <span className="cz-grabber" aria-hidden />
            <div className="cz-row-head"><h2 id="rv-confirm-title">A confirmar</h2><span>{toConfirm.length} {toConfirm.length === 1 ? "entrada" : "entradas"}</span></div>
            {!yearStarted ? <p className="cz-none">Quando {year} começar, as entradas lançadas no Fluxo aparecem aqui para você confirmar o recebimento.</p>
              : toConfirm.length === 0 ? <p className="cz-none">Tudo o que foi lançado até {lower(INCOME_MONTHS[Math.min(11, nowPeriod - year * 12)])} já está confirmado.</p>
              : <ul className="cz-list rv-confirm-list">
                {toConfirm.map(item => <li key={`${item.monthIdx}-${item.itemIdx}`}>
                  <span className="cz-avatar" style={{ background: ACCENT, color: ACCENT_INK }} aria-hidden>{item.label.trim().slice(0, 1).toLocaleUpperCase("pt-BR") || "•"}</span>
                  <span className="cz-item-text"><strong>{item.label}</strong><small>{SHORT[item.period % 12]}{item.late ? " · atrasada" : ""} · {money(item.amount)}</small></span>
                  <button type="button" className="rv-received" disabled={!canEdit} onClick={() => store.toggleCashflowPaid(item.monthIdx, "incomes", item.itemIdx)} aria-label={`Marcar ${item.label} como recebida`}><Check size={15} aria-hidden />Recebi</button>
                </li>)}
              </ul>}
          </section>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Meta de faturamento de {year}</DialogTitle>
            <DialogDescription>Use um valor para o ano todo ou defina cada mês. O progresso continua vindo das entradas confirmadas no Fluxo.</DialogDescription>
          </DialogHeader>
          <div className="rv-mode" role="radiogroup" aria-label="Como definir a meta">
            <button type="button" role="radio" aria-checked={mode === "annual"} onClick={() => setMode("annual")}>Valor do ano</button>
            <button type="button" role="radio" aria-checked={mode === "monthly"} onClick={() => { if (mode === "annual") { const amount = parseAmount(annualDraft); if (amount !== null) setMonthlyDraft(splitAnnualGoal(amount).map(toInput)); } setMode("monthly"); }}>Mês a mês</button>
          </div>
          {mode === "annual"
            ? <label className="rv-field">Meta para {year}<Input inputMode="decimal" value={annualDraft} onChange={event => setAnnualDraft(event.target.value)} placeholder="60.000,00" /><small>Dividida em 12 meses iguais.</small></label>
            : <div className="rv-month-fields">{INCOME_MONTHS.map((name, index) => <label key={name} className="rv-field">{name}<Input inputMode="decimal" value={monthlyDraft[index] ?? ""} placeholder="0,00" onChange={event => setMonthlyDraft(previous => previous.map((value, i) => i === index ? event.target.value : value))} /></label>)}</div>}
          {error && <p role="alert" className="rv-error">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={saveDialog}>Salvar meta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  </>;
}
