import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleHelp } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { useAuth } from "@/hooks/useAuth";
import { money, monthNumber, pendingPayments } from "@/lib/planningTools";
import { FINANCE_TERMS } from "@/lib/financeCalculations";
import { buildBalanceProjection, surplusProjectionHorizon } from "@/lib/dashboardPresentation";
import { AnimatedAmount } from "@/overview-proposal/AnimatedAmount";
import { OverviewDebtCard } from "@/overview-proposal/OverviewDebtCard";
import { ProposalHealthScore } from "@/overview-proposal/ProposalHealthScore";
import { MonthlyCashflowTrend } from "@/components/MonthlyCashflowTrend";
import { GettingStarted } from "@/components/GettingStarted";
import { DashboardDisclosure } from "@/components/DashboardDisclosure";
import { IncomeCoverage } from "@/components/IncomeCoverage";
import { AnnualSubscriptionsCard } from "@/components/AnnualSubscriptionsCard";
import { CashflowSankey } from "@/components/CashflowSankey";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const cents = (items: { amount: number }[]) => items.reduce((total, item) => total + Math.round(item.amount * 100), 0) / 100;
const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** Short definition behind a "?" instead of a paragraph under every number. */
function Hint({ text }: { text: string }) {
  return <Tooltip><TooltipTrigger asChild><button type="button" className="sc-hint" aria-label={text}><CircleHelp size={14} aria-hidden /></button></TooltipTrigger><TooltipContent className="max-w-64 text-xs">{text}</TooltipContent></Tooltip>;
}

function greeting(name: string) {
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date()));
  const part = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const first = name.trim().split(/\s+/)[0];
  return first ? `${part}, ${first}.` : `${part}.`;
}

export default function InicioPage() {
  const store = useFinanceStore();
  const { displayName } = useAuth();
  const [chartMode, setChartMode] = useState<"monthly" | "accumulated">("accumulated");
  const [chosenEnd, setChosenEnd] = useState<number | null>(null);
  const selectMonth = (index: number) => { if (index !== store.selectedMonth) { store.setSelectedMonth(index); setChosenEnd(null); } };

  const month = store.currentCashflow;
  const income = store.totalIncome;
  const outflow = store.totalExpense;
  const surplus = store.expectedBalance;
  const negative = surplus < 0;

  const payments = pendingPayments(month, store.banks);
  const monthPayments = payments.filter(item => !item.carriedOver);
  const arrears = payments.filter(item => item.carriedOver);
  const toPay = cents(monthPayments);
  const arrearsTotal = cents(arrears);
  const overdueCount = payments.filter(item => item.overdue).length;
  const received = cents(month.incomes.filter(item => item.paid));
  const paid = Math.max(0, Math.round((outflow - toPay) * 100) / 100);
  const committed = income > 0 ? Math.min(100, Math.round(outflow / income * 100)) : outflow > 0 ? 100 : 0;
  const scale = Math.max(income, outflow, 1);

  const maxHorizon = surplusProjectionHorizon(store.cashflowMonths, store.banks, store.selectedMonth);
  const horizon = Math.max(0, Math.min(chosenEnd ?? maxHorizon, maxHorizon));
  const points = buildBalanceProjection(store.cashflowMonths, store.banks, store.selectedMonth, horizon, true);
  const last = points[points.length - 1];
  const accumulated = last?.forecast ?? last?.planned ?? 0;
  const offsetLabel = (offset: number) => new Date(month.year, monthNumber(month.month) - 1 + offset, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const visible = points.slice(-6);
  const values = visible.map(point => chartMode === "monthly" ? point.net : point.forecast ?? point.planned ?? 0);
  const low = Math.min(0, ...values), high = Math.max(1, ...values);
  const coords = values.map((value, index) => ({ x: values.length === 1 ? 360 : 24 + index / (values.length - 1) * 672, y: 132 - (value - low) / (high - low || 1) * 112 }));
  const zeroY = 132 - (0 - low) / (high - low || 1) * 112;

  return (
    <div className="page-container sc-home">
      <header className="sc-home-head">
        <div>
          <p className="sc-greeting">{greeting(displayName || "")}</p>
          <h1>{month.month} <span>de {month.year}</span></h1>
        </div>
        <div className="sc-period" role="group" aria-label="Mês de referência">
          <button type="button" aria-label="Mês anterior" disabled={store.selectedMonth <= 0} onClick={() => selectMonth(store.selectedMonth - 1)}><ChevronLeft size={17} aria-hidden /></button>
          <label className="sr-only" htmlFor="sc-month">Mês de referência</label>
          <select id="sc-month" value={store.selectedMonth} onChange={event => selectMonth(Number(event.target.value))}>{store.cashflowMonths.map((item, index) => <option key={`${item.month}-${item.year}`} value={index}>{item.month} {item.year}</option>)}</select>
          <button type="button" aria-label="Próximo mês" disabled={store.selectedMonth >= store.cashflowMonths.length - 1} onClick={() => selectMonth(store.selectedMonth + 1)}><ChevronRight size={17} aria-hidden /></button>
        </div>
      </header>

      <GettingStarted />

      <div className="sc-home-top">
      <section className={cn("sc-hero", negative && "is-negative")} aria-labelledby="sc-hero-title">
        <div className="sc-hero-top">
          <h2 id="sc-hero-title">{negative ? "Falta para fechar o mês" : FINANCE_TERMS.forecastSurplus.label}<Hint text={FINANCE_TERMS.forecastSurplus.hint} /></h2>
          <Link to="/lancamentos" className="sc-text-link">Abrir o fluxo do mês <ArrowUpRight size={14} aria-hidden /></Link>
        </div>
        <p className="sc-hero-figure" aria-live="polite"><AnimatedAmount value={Math.abs(surplus)} /></p>
        <div className="sc-hero-meta">
          <p className="sc-hero-caption">{income > 0 ? `${committed}% da renda do mês já está comprometida com saídas.` : "Sem renda lançada neste mês."}</p>
        </div>

        <div className="sc-ledger" aria-hidden>
          <span className="sc-ledger-row"><i className="is-income" style={{ width: `${income / scale * 100}%` }} /></span>
          <span className="sc-ledger-row"><i className="is-outflow" style={{ width: `${outflow / scale * 100}%` }} /></span>
        </div>
        <dl className="sc-equation">
          <div><dt><i className="sc-dot is-income" />{FINANCE_TERMS.monthIncome.label}<Hint text={FINANCE_TERMS.monthIncome.hint} /></dt><dd><AnimatedAmount value={income} /></dd><dd className="sc-equation-sub">Recebido {money(received)}</dd></div>
          <span className="sc-equation-sign" aria-hidden>−</span>
          <div><dt><i className="sc-dot is-outflow" />{FINANCE_TERMS.monthOutflow.label}<Hint text={FINANCE_TERMS.monthOutflow.hint} /></dt><dd><AnimatedAmount value={outflow} /></dd><dd className="sc-equation-sub">Pago {money(paid)}</dd></div>
          <span className="sc-equation-sign" aria-hidden>=</span>
          <div><dt>{negative ? "Falta" : "Sobra"}</dt><dd className={negative ? "text-expense" : "text-income"}><AnimatedAmount value={Math.abs(surplus)} /></dd></div>
        </dl>
      </section>
      <OverviewDebtCard banks={store.banks} creditors={store.creditors} month={month} showHealth={false} />
      </div>

      <div className="sc-home-grid">
        <section className="sc-panel sc-health-card" aria-label="Saúde financeira"><ProposalHealthScore /></section>
        <section className="sc-panel sc-due" aria-labelledby="sc-due-title">
          <div className="sc-panel-head">
            <div><h2 id="sc-due-title">Falta pagar</h2><p>{monthPayments.length ? `${monthPayments.length} ${monthPayments.length === 1 ? "conta" : "contas"} de ${month.month.toLocaleLowerCase("pt-BR")}` : `Nada pendente em ${month.month.toLocaleLowerCase("pt-BR")}`}</p></div>
            <p className="sc-figure"><AnimatedAmount value={toPay} /></p>
          </div>
          {arrears.length > 0 && <Link to="/lancamentos#vencimentos" className="sc-alert">
            <strong>{arrears.length} {arrears.length === 1 ? "fatura atrasada" : "faturas atrasadas"} de meses anteriores</strong><span>{money(arrearsTotal)}</span>
          </Link>}
          {payments.length ? <ul className="sc-due-list">
            {payments.slice(0, 4).map(item => <li key={item.id}>
              <span className={cn("sc-due-date", item.overdue && "text-expense")}>{item.dueDate ? shortDate(item.dueDate) : "sem data"}</span>
              <span className="sc-due-name"><strong>{item.title}</strong><small>{item.source}{item.overdue ? ", em atraso" : ""}</small></span>
              <span className="text-money">{money(item.amount)}</span>
            </li>)}
          </ul> : <p className="sc-empty"><Check size={16} aria-hidden /> Tudo pago neste mês.</p>}
          <Link to="/lancamentos#vencimentos" className="sc-text-link">{payments.length > 4 ? `Ver as ${payments.length} pendências no Fluxo` : "Ver vencimentos no Fluxo"} <ArrowUpRight size={14} aria-hidden /></Link>
          {overdueCount > 0 && <span className="sr-only">{overdueCount} em atraso.</span>}
        </section>
      </div>

      <MonthlyCashflowTrend months={store.cashflowMonths} banks={store.banks} selected={store.selectedMonth} onSelect={selectMonth} />

      <section className="sc-panel sc-forecast" aria-labelledby="sc-forecast-title">
        <div className="sc-panel-head">
          <div><h2 id="sc-forecast-title">E nos próximos meses?</h2><p>Soma das sobras previstas a partir de {month.month.toLocaleLowerCase("pt-BR")}. Não é dinheiro guardado.</p></div>
          <label className="sc-field sc-field-inline"><span>Até</span>
            <select value={horizon} onChange={event => setChosenEnd(Number(event.target.value))}>{Array.from({ length: maxHorizon + 1 }, (_, index) => <option key={index} value={index}>{offsetLabel(index)}</option>)}</select>
          </label>
        </div>
        <div className="sc-forecast-body">
          <div className="sc-forecast-total"><span>Acumulado previsto</span><p className={cn("sc-figure", accumulated < 0 ? "text-expense" : "text-income")}><AnimatedAmount value={accumulated} /></p></div>
          <div className="sc-forecast-chart">
            <div className="sc-segments" role="group" aria-label="Exibição do gráfico">
              <button type="button" aria-pressed={chartMode === "monthly"} onClick={() => setChartMode("monthly")}>Por mês</button>
              <button type="button" aria-pressed={chartMode === "accumulated"} onClick={() => setChartMode("accumulated")}>Acumulado</button>
            </div>
            <svg viewBox="0 0 720 150" role="img" aria-label={`${chartMode === "monthly" ? "Sobra de cada mês" : "Sobra acumulada"}; valores na tabela abaixo.`}>
              <line x1="16" x2="704" y1={zeroY} y2={zeroY} className="sc-chart-zero" />
              <path d={coords.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ")} className="sc-chart-line" />
              {coords.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" className={values[i] < 0 ? "sc-chart-point is-negative" : "sc-chart-point"} />)}
            </svg>
            <ol className="sc-chart-values" style={{ gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))` }}>
              {visible.map((point, index) => <li key={point.label}><span>{point.label}</span><strong className={values[index] < 0 ? "text-expense" : undefined}>{money(values[index])}</strong>{point.source === "Média estimada" && <small>estimado</small>}</li>)}
            </ol>
          </div>
        </div>
        <details className="sc-details">
          <summary>Como a projeção é calculada</summary>
          <div>
            <p className="sc-note">Cada mês soma a renda e subtrai as saídas lançadas, incluindo parcelas de cartão. Meses sem lançamentos repetem a média dos três últimos meses com registros.</p>
            <div className="sc-table-wrap"><table className="sc-table"><caption className="sr-only">Memória da projeção</caption><thead><tr><th>Mês</th><th>Sobra no mês</th><th>Acumulado</th><th>Base</th></tr></thead>
              <tbody>{points.map(point => <tr key={point.label}><th scope="row">{point.label}</th><td>{money(point.net)}</td><td>{money(point.forecast ?? point.planned ?? 0)}</td><td>{point.source}</td></tr>)}</tbody></table></div>
          </div>
        </details>
      </section>

      <DashboardDisclosure title="Relatórios" description="Cobertura da renda, assinaturas e para onde vai o dinheiro">
        <div className="sc-stack">
          <IncomeCoverage />
          <AnnualSubscriptionsCard />
          <CashflowSankey />
        </div>
      </DashboardDisclosure>
    </div>
  );
}
