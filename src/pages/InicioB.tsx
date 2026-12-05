import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight, CircleHelp, Sparkles } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { useAuth } from "@/hooks/useAuth";
import { money, monthNumber, pendingPayments } from "@/lib/planningTools";
import { FINANCE_TERMS, monthIncome, monthOutflow } from "@/lib/financeCalculations";
import { buildBalanceProjection, surplusProjectionHorizon } from "@/lib/dashboardPresentation";
import { monthlyFlow } from "@/overview-proposal/monthlyFlow";
import { cashflowMonthSummary } from "@/lib/cashflowMonthSummary";
import { useHealthScore } from "@/overview-proposal/healthScore";
import { ProposalHealthScore } from "@/overview-proposal/ProposalHealthScore";
import { OverviewDebtCard } from "@/overview-proposal/OverviewDebtCard";
import { getCardColor } from "@/data/cardColors";
import { GettingStarted } from "@/components/GettingStarted";
import { DashboardDisclosure } from "@/components/DashboardDisclosure";
import { IncomeCoverage } from "@/components/IncomeCoverage";
import { AnnualSubscriptionsCard } from "@/components/AnnualSubscriptionsCard";
import { CashflowSankey } from "@/components/CashflowSankey";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/* Paleta categórica validada para fundo escuro (#0E1117): ordem fixa, nunca reciclada. */
const CATEGORY_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef"];
const OTHER_COLOR = "#5b6474";
const cents = (value: number) => Math.round(value * 100);

/** Valor com R$ e centavos menores: o número inteiro carrega a leitura. */
function Money({ value, signed = false, className }: { value: number; signed?: boolean; className?: string }) {
  const negative = value < 0;
  const [int, dec] = Math.abs(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(",");
  return <span className={cn("sb-money", className)}>
    <span className="sr-only">{money(value)}</span>
    <span aria-hidden><small>{negative ? "−" : signed ? "+" : ""}R$</small>{int}<small>,{dec}</small></span>
  </span>;
}

/** Saudação pelo horário do aparelho: bom dia até 12h, boa tarde até 18h, boa noite no resto. */
function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour >= 5 && hour < 12 ? "Bom dia" : hour >= 12 && hour < 18 ? "Boa tarde" : "Boa noite";
}

function Hint({ text }: { text: string }) {
  return <Tooltip><TooltipTrigger asChild><button type="button" className="sb-hint" aria-label={text}><CircleHelp size={14} aria-hidden /></button></TooltipTrigger><TooltipContent className="max-w-64 text-xs">{text}</TooltipContent></Tooltip>;
}

function CardHead({ title, to, hint, children }: { title: string; to?: string; hint?: string; children?: React.ReactNode }) {
  return <div className="sb-card-head">
    <h2>{title}{hint && <Hint text={hint} />}</h2>
    {children}
    {to && <Link to={to} className="sb-round-link" aria-label={`Abrir ${title}`}><ArrowUpRight size={16} aria-hidden /></Link>}
  </div>;
}

function Delta({ now, before, invert = false }: { now: number; before: number | null; invert?: boolean }) {
  if (before === null) return <span className="sb-delta">sem mês anterior</span>;
  const diff = Math.round((now - before) * 100) / 100;
  if (diff === 0) return <span className="sb-delta">igual ao mês anterior</span>;
  const good = invert ? diff < 0 : diff > 0;
  return <span className={cn("sb-delta", good ? "is-good" : "is-bad")}>{diff > 0 ? "▲" : "▼"} {money(Math.abs(diff))} <span>vs. mês anterior</span></span>;
}

export default function InicioBPage() {
  const store = useFinanceStore();
  const { displayName } = useAuth();
  const health = useHealthScore();
  const [hoverBar, setHoverBar] = useState<number | null>(null);
  const [hoverSlice, setHoverSlice] = useState<number | null>(null);

  const month = store.currentCashflow;
  const income = store.totalIncome, outflow = store.totalExpense, surplus = store.expectedBalance;
  const negative = surplus < 0;
  const previous = store.selectedMonth > 0 ? store.cashflowMonths[store.selectedMonth - 1] : undefined;
  const prevSurplus = previous ? monthIncome(previous) - monthOutflow(previous, store.banks) : null;
  const selectMonth = (index: number) => store.setSelectedMonth(Math.max(0, Math.min(store.cashflowMonths.length - 1, index)));

  /* Últimos seis meses até o selecionado: mesmas definições de renda e saídas do resto do app. */
  const history = useMemo(() => store.cashflowMonths.slice(Math.max(0, store.selectedMonth - 5), store.selectedMonth + 1).map(item => {
    const inc = monthIncome(item), out = monthOutflow(item, store.banks);
    return { label: item.month.slice(0, 3), full: `${item.month} ${item.year}`, income: inc, outflow: out, net: Math.round((inc - out) * 100) / 100 };
  }), [store.cashflowMonths, store.selectedMonth, store.banks]);

  const categories = useMemo(() => {
    const flow = monthlyFlow(month, store.banks);
    const items = flow.destinations.filter(item => item.kind === "expense").sort((a, b) => b.value - a.value);
    const top = items.slice(0, CATEGORY_COLORS.length - (items.length > CATEGORY_COLORS.length ? 1 : 0));
    const rest = items.slice(top.length);
    const list = top.map((item, index) => ({ label: item.label, value: item.value, color: CATEGORY_COLORS[index] }));
    if (rest.length) list.push({ label: "Outras", value: rest.reduce((sum, item) => sum + cents(item.value), 0) / 100, color: OTHER_COLOR });
    const total = list.reduce((sum, item) => sum + cents(item.value), 0) / 100;
    return { list, total };
  }, [month, store.banks]);

  const payments = pendingPayments(month, store.banks);
  const monthPayments = payments.filter(item => !item.carriedOver);
  const arrears = payments.filter(item => item.carriedOver);
  const summary = cashflowMonthSummary(month, store.banks).totals;
  const status = summary?.status ?? { received: 0, receivable: 0, paid: 0, payable: 0 };
  const flowScale = Math.max(1, income, outflow);
  const activeBanks = store.banks.filter(bank => bank.status !== "cancelado");
  const goals = [...store.goals].sort((a, b) => (b.savedAmount / (b.targetAmount || 1)) - (a.savedAmount / (a.targetAmount || 1))).slice(0, 3);

  const horizon = surplusProjectionHorizon(store.cashflowMonths, store.banks, store.selectedMonth);
  const projection = buildBalanceProjection(store.cashflowMonths, store.banks, store.selectedMonth, Math.max(horizon, 5), true).slice(0, 6);
  const projectionEnd = projection.at(-1);
  const projectionTotal = projectionEnd?.forecast ?? projectionEnd?.planned ?? 0;

  /* Geometria dos gráficos */
  const barMax = Math.max(1, ...history.flatMap(h => [h.income, h.outflow]));
  const projMin = Math.min(0, ...projection.map(p => p.forecast ?? p.planned ?? 0)), projMax = Math.max(1, ...projection.map(p => p.forecast ?? p.planned ?? 0));
  const projPts = projection.map((p, i) => ({ x: projection.length === 1 ? 150 : i / (projection.length - 1) * 300, y: 92 - ((p.forecast ?? p.planned ?? 0) - projMin) / (projMax - projMin || 1) * 80 }));
  const circumference = 2 * Math.PI * 62;
  let offset = 0;
  const slices = categories.list.map(item => {
    const length = categories.total > 0 ? item.value / categories.total * circumference : 0;
    const slice = { ...item, length: Math.max(0, length - 3), offset };
    offset += length;
    return slice;
  });
  const activeSlice = hoverSlice !== null ? categories.list[hoverSlice] : null;
  const first = (displayName || "").trim().split(/\s+/)[0];

  return (
    <div className="sb-home">
      <header className="sb-head">
        <h1>{greeting()}{first ? `, ${first}` : ""}</h1>
        <div className="sb-period" role="group" aria-label="Mês de referência">
          <button type="button" aria-label="Mês anterior" disabled={store.selectedMonth <= 0} onClick={() => selectMonth(store.selectedMonth - 1)}><ChevronLeft size={16} aria-hidden /></button>
          <label className="sr-only" htmlFor="sb-month">Mês de referência</label>
          <select id="sb-month" value={store.selectedMonth} onChange={event => selectMonth(Number(event.target.value))}>{store.cashflowMonths.map((item, index) => <option key={`${item.month}-${item.year}`} value={index}>{item.month} {item.year}</option>)}</select>
          <button type="button" aria-label="Próximo mês" disabled={store.selectedMonth >= store.cashflowMonths.length - 1} onClick={() => selectMonth(store.selectedMonth + 1)}><ChevronRight size={16} aria-hidden /></button>
        </div>
      </header>

      <GettingStarted />

      <div className="sb-bento">
        {/* Balanço do mês: renda x saídas, o que já foi pago/recebido e o que falta pagar */}
        <section className={cn("sb-card sb-balance", negative && "is-negative")} aria-labelledby="sb-balance-title">
          <CardHead title="Balanço do mês" to="/lancamentos" />
          <div className="sb-balance-result">
            <span>{negative ? "Falta para fechar" : FINANCE_TERMS.forecastSurplus.label}<Hint text={FINANCE_TERMS.forecastSurplus.hint} /></span>
            <p id="sb-balance-title" className={negative ? "text-expense" : "text-income"}><Money value={surplus} /></p>
            <Delta now={surplus} before={prevSurplus} />
          </div>
          <dl className="sb-flow">
            <div>
              <dt><i className="is-income" aria-hidden />{FINANCE_TERMS.monthIncome.label}<Hint text={FINANCE_TERMS.monthIncome.hint} /></dt>
              <dd><Money value={income} /></dd>
              <span className="sb-flow-bar" aria-hidden><i className="is-income" style={{ width: `${status.received / flowScale * 100}%` }} /><i className="is-income is-pending" style={{ width: `${status.receivable / flowScale * 100}%` }} /></span>
              <small>Recebido {money(status.received)} · a receber {money(status.receivable)}</small>
            </div>
            <div>
              <dt><i className="is-outflow" aria-hidden />{FINANCE_TERMS.monthOutflow.label}<Hint text={FINANCE_TERMS.monthOutflow.hint} /></dt>
              <dd><Money value={outflow} /></dd>
              <span className="sb-flow-bar" aria-hidden><i className="is-outflow" style={{ width: `${status.paid / flowScale * 100}%` }} /><i className="is-outflow is-pending" style={{ width: `${status.payable / flowScale * 100}%` }} /></span>
              <small>Pago {money(status.paid)} · <Link to="/lancamentos#vencimentos" className="sb-inline-link">falta pagar <strong>{money(status.payable)}</strong> em {monthPayments.length} {monthPayments.length === 1 ? "conta" : "contas"}</Link></small>
            </div>
          </dl>
          {arrears.length > 0 && <Link to="/lancamentos#vencimentos" className="sb-arrears">{arrears.length} {arrears.length === 1 ? "fatura atrasada" : "faturas atrasadas"} de meses anteriores · {money(arrears.reduce((sum, item) => sum + cents(item.amount), 0) / 100)}</Link>}
          <p className="sb-flow-key" aria-hidden><i /> cheio: já pago ou recebido <i className="is-pending" /> claro: pendente</p>
        </section>

        {/* Saúde financeira no topo, ao lado dos números do mês */}
        <section className="sb-card sb-health" aria-label="Saúde financeira"><ProposalHealthScore /></section>

        {/* Mesmo cartão de dívida da Proposta A */}
        <OverviewDebtCard banks={store.banks} creditors={store.creditors} month={month} showHealth={false} />

        <section className="sb-card sb-insight" aria-labelledby="sb-insight-title">
          <span className="sb-insight-icon" aria-hidden><Sparkles size={16} /></span>
          <h2 id="sb-insight-title">{negative ? `${month.month} fecha ${money(Math.abs(surplus))} no negativo` : `Sobram ${money(surplus)} em ${month.month.toLocaleLowerCase("pt-BR")}`}</h2>
          <p>{health.hasRecords ? (health.tips[0] ?? "Seu indicador está estável. Continue acompanhando.") : "Lance sua renda e suas contas para receber dicas."}</p>
          <Link to={negative ? "/lancamentos" : "/planos"} className="sb-insight-link">{negative ? "Revisar saídas do mês" : "Reforçar um objetivo"} <ArrowUpRight size={14} aria-hidden /></Link>
        </section>

        {/* Entradas e saídas por mês */}
        <section className="sb-card sb-bars" aria-labelledby="sb-bars-title">
          <CardHead title="Entradas e saídas" to="/lancamentos">
            <ul className="sb-legend" aria-label="Legenda"><li><i className="is-income" />Renda</li><li><i className="is-outflow" />Saídas</li></ul>
          </CardHead>
          <p className="sb-chart-caption" aria-live="polite">{hoverBar !== null ? <><strong>{history[hoverBar].full}</strong> · renda {money(history[hoverBar].income)} · saídas {money(history[hoverBar].outflow)} · sobra {money(history[hoverBar].net)}</> : "Passe o mouse ou toque num mês para ver os valores."}</p>
          <div className="sb-bar-plot" role="img" aria-label={`Renda e saídas por mês: ${history.map(h => `${h.full}, renda ${money(h.income)}, saídas ${money(h.outflow)}`).join("; ")}`}>
            {history.map((h, i) => <button type="button" key={h.full} className={cn("sb-bar-group", i === history.length - 1 && "is-current", hoverBar === i && "is-hover")} onMouseEnter={() => setHoverBar(i)} onMouseLeave={() => setHoverBar(null)} onFocus={() => setHoverBar(i)} onBlur={() => setHoverBar(null)} aria-label={`${h.full}: renda ${money(h.income)}, saídas ${money(h.outflow)}`}>
              <span className="sb-bar-pair">
                <i className="is-income" style={{ height: `${h.income / barMax * 100}%` }} />
                <i className="is-outflow" style={{ height: `${h.outflow / barMax * 100}%` }} />
              </span>
              <span className="sb-bar-label">{h.label}</span>
            </button>)}
          </div>
        </section>

        {/* Saídas por categoria */}
        <section className="sb-card sb-donut" aria-labelledby="sb-donut-title">
          <CardHead title="Para onde vai o dinheiro" to="/lancamentos" />
          {categories.total > 0 ? <div className="sb-donut-body">
            <div className="sb-donut-chart">
              <svg viewBox="0 0 160 160" role="img" aria-label={`Saídas por categoria: ${categories.list.map(c => `${c.label} ${money(c.value)}`).join("; ")}`}>
                <circle cx="80" cy="80" r="62" className="sb-donut-track" />
                {slices.map((slice, index) => <circle key={slice.label} cx="80" cy="80" r="62" stroke={slice.color} strokeDasharray={`${slice.length} ${circumference}`} strokeDashoffset={-slice.offset} className={cn("sb-donut-slice", hoverSlice !== null && hoverSlice !== index && "is-dim")} onMouseEnter={() => setHoverSlice(index)} onMouseLeave={() => setHoverSlice(null)} />)}
              </svg>
              <div className="sb-donut-center" aria-hidden><span>{activeSlice ? activeSlice.label : "Saídas"}</span><strong>{money(activeSlice ? activeSlice.value : categories.total)}</strong></div>
            </div>
            <ul className="sb-donut-legend">
              {categories.list.map((item, index) => <li key={item.label} onMouseEnter={() => setHoverSlice(index)} onMouseLeave={() => setHoverSlice(null)} className={hoverSlice === index ? "is-active" : undefined}>
                <i style={{ background: item.color }} /><span>{item.label}</span><strong>{money(item.value)}</strong><small>{Math.round(item.value / categories.total * 100)}%</small>
              </li>)}
            </ul>
          </div> : <p className="sb-empty">Sem saídas lançadas neste mês.</p>}
        </section>

        {/* Cartões */}
        <section className="sb-card sb-cards" aria-labelledby="sb-cards-title">
          <CardHead title="Cartões" to="/cartoes" />
          <span className="sr-only" id="sb-cards-title">Cartões</span>
          <ul className="sb-list">
            {activeBanks.slice(0, 4).map(bank => {
              const used = bank.limitTotal > 0 ? Math.min(100, bank.limitUsed / bank.limitTotal * 100) : 0;
              return <li key={bank.id} className="sb-card-row">
                <span className="sb-card-chip" style={{ background: getCardColor(bank.color).hex }} aria-hidden />
                <span className="sb-list-name"><strong>{bank.name}</strong>
                  <span className="sb-meter" role="meter" aria-label={`Limite usado de ${bank.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}><span style={{ width: `${used}%` }} className={used > 90 ? "is-high" : undefined} /></span>
                  <small>{money(bank.limitUsed)} de {money(bank.limitTotal)}</small>
                </span>
              </li>;
            })}
            {!activeBanks.length && <li className="sb-empty">Nenhum cartão cadastrado.</li>}
          </ul>
        </section>


        {/* Objetivos */}
        <section className="sb-card sb-goals" aria-labelledby="sb-goals-title">
          <CardHead title="Objetivos" to="/planos" />
          <span className="sr-only" id="sb-goals-title">Objetivos</span>
          <ul className="sb-goal-list">
            {goals.map(goal => {
              const pct = goal.targetAmount > 0 ? Math.min(100, goal.savedAmount / goal.targetAmount * 100) : 0;
              const r = 22, c = 2 * Math.PI * r;
              return <li key={goal.id}>
                <svg viewBox="0 0 56 56" aria-hidden><circle cx="28" cy="28" r={r} className="sb-ring-track" /><circle cx="28" cy="28" r={r} className="sb-ring" strokeDasharray={`${pct / 100 * c} ${c}`} /></svg>
                <span className="sb-goal-pct">{Math.round(pct)}%</span>
                <span className="sb-list-name"><strong>{goal.title}</strong><small>{money(goal.savedAmount)} de {money(goal.targetAmount)}</small></span>
              </li>;
            })}
            {!goals.length && <li className="sb-empty">Crie um objetivo em Planos.</li>}
          </ul>
        </section>

        {/* Próximos meses */}
        <section className="sb-card sb-forecast" aria-labelledby="sb-forecast-title">
          <CardHead title="Próximos meses" hint="Soma das sobras previstas a partir do mês selecionado. Meses sem lançamentos usam a média dos três últimos. Não é dinheiro guardado." />
          <p className={cn("sb-kpi-value", projectionTotal < 0 && "text-expense")} id="sb-forecast-title"><Money value={projectionTotal} /></p>
          <span className="sb-delta">acumulado previsto até {projectionEnd?.label ?? month.month}</span>
          <svg className="sb-proj" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={`Acumulado previsto: ${projection.map(p => `${p.label} ${money(p.forecast ?? p.planned ?? 0)}`).join("; ")}`}>
            <line x1="0" x2="300" y1={92 - (0 - projMin) / (projMax - projMin || 1) * 80} y2={92 - (0 - projMin) / (projMax - projMin || 1) * 80} className="sb-zero" />
            <path d={projPts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ")} className="sb-proj-line" />
            {projPts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3.5" className={projection[i].source === "Média estimada" ? "is-estimate" : undefined} />)}
          </svg>
          <ol className="sb-spark-labels">{projection.map(p => <li key={p.label}>{p.label.split(" ")[0]}</li>)}</ol>
        </section>
      </div>

      <DashboardDisclosure title="Relatórios" description="Cobertura da renda, assinaturas e o caminho de cada real">
        <div className="sc-stack"><IncomeCoverage /><AnnualSubscriptionsCard /><CashflowSankey /></div>
      </DashboardDisclosure>
      <p className="sb-footnote">Valores do mês {monthNumber(month.month).toString().padStart(2, "0")}/{month.year}. Previsões não são saldo no banco.</p>
    </div>
  );
}
