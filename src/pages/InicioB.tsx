import { lazy, Suspense, useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, CircleHelp } from "lucide-react";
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
import { cardColorFor } from "@/data/cardColors";
import { inkOn } from "@/lib/cardInk";
import { MoneyBar, type MoneyBarItem } from "@/components/MoneyBar";
import { GettingStarted } from "@/components/GettingStarted";
import { DashboardDisclosure } from "@/components/DashboardDisclosure";
import { IncomeCoverage } from "@/components/IncomeCoverage";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { buildAdvisorPlan } from "@/lib/advisor";
import { useAdvisorMode } from "@/lib/advisorMode";
import { dayNumber, pickLesson } from "@/lib/advisorWisdom";

/* Os gráficos (recharts) ficam fora do carregamento inicial: este cartão está no fim da página. */
const AnnualSubscriptionsCard = lazy(() => import("@/components/AnnualSubscriptionsCard").then(module => ({ default: module.AnnualSubscriptionsCard })));

/* Paleta categórica validada para fundo escuro (#0E1117): ordem fixa, nunca reciclada. */
const CATEGORY_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef"];
const KNOWN = ["Moradia", "Cartões", "Alimentação", "Transporte", "Contas", "Lazer"];
/** Cada categoria tem sua cor preferida, para não trocar de cor quando muda de posição entre os meses. */
const preferredColor = (label: string) => {
  const known = KNOWN.indexOf(label);
  return known >= 0 ? known : [...label].reduce((sum, char) => sum + char.charCodeAt(0), 0) % CATEGORY_COLORS.length;
};
function categoryColors(labels: string[]) {
  const free = [...CATEGORY_COLORS], result = new Map<string, string>();
  const known = (label: string) => KNOWN.includes(label) ? 0 : 1;
  for (const label of [...labels].sort((a, b) => known(a) - known(b) || a.localeCompare(b, "pt-BR"))) {
    const wish = CATEGORY_COLORS[preferredColor(label)], at = Math.max(0, free.indexOf(wish));
    result.set(label, free.splice(at, 1)[0] ?? OTHER_COLOR);
  }
  return result;
}
const OTHER_COLOR = "#7d8798";
const SURPLUS_COLOR = "#35e09a";
const cents = (value: number) => Math.round(value * 100);

/** Valor com R$ e centavos menores: o número inteiro carrega a leitura. */
function Money({ value, signed = false, className }: { value: number; signed?: boolean; className?: string }) {
  const negative = value < 0;
  const [int, dec] = Math.abs(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(",");
  return <span className={cn("hm-money", className)}>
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
  return <Tooltip><TooltipTrigger asChild><button type="button" className="hm-hint" aria-label={text}><CircleHelp size={14} aria-hidden /></button></TooltipTrigger><TooltipContent className="max-w-64 text-xs">{text}</TooltipContent></Tooltip>;
}

function PanelHead({ id, title, to, action }: { id: string; title: string; to: string; action: string }) {
  return <div className="hm-panel-head"><h2 id={id}>{title}</h2><Link to={to}>{action}</Link></div>;
}

function Delta({ now, before, invert = false }: { now: number; before: number | null; invert?: boolean }) {
  if (before === null) return <span className="hm-delta">sem mês anterior</span>;
  const diff = Math.round((now - before) * 100) / 100;
  if (diff === 0) return <span className="hm-delta">igual ao mês anterior</span>;
  const good = invert ? diff < 0 : diff > 0;
  return <span className={cn("hm-delta", good ? "is-good" : "is-bad")}>{diff > 0 ? "▲" : "▼"} {money(Math.abs(diff))} <span>vs. mês anterior</span></span>;
}

export default function InicioBPage() {
  const store = useFinanceStore();
  const { displayName } = useAuth();
  const health = useHealthScore();

  const month = store.currentCashflow;
  const income = store.totalIncome, outflow = store.totalExpense, surplus = store.expectedBalance;
  const negative = surplus < 0;
  const previous = store.selectedMonth > 0 ? store.cashflowMonths[store.selectedMonth - 1] : undefined;
  const prevSurplus = previous ? monthIncome(previous) - monthOutflow(previous, store.banks) : null;
  const selectMonth = (index: number) => store.setSelectedMonth(Math.max(0, Math.min(store.cashflowMonths.length - 1, index)));

  const categories = useMemo(() => {
    const flow = monthlyFlow(month, store.banks);
    const items = flow.destinations.filter(item => item.kind === "expense").sort((a, b) => b.value - a.value);
    const top = items.slice(0, CATEGORY_COLORS.length - (items.length > CATEGORY_COLORS.length ? 1 : 0));
    const rest = items.slice(top.length);
    const colors = categoryColors(top.map(item => item.label));
    const list = top.map(item => ({ label: item.label, value: item.value, color: colors.get(item.label) ?? OTHER_COLOR }));
    if (rest.length) list.push({ label: "Outras", value: rest.reduce((sum, item) => sum + cents(item.value), 0) / 100, color: OTHER_COLOR });
    return list;
  }, [month, store.banks]);

  const payments = pendingPayments(month, store.banks);
  const monthPayments = payments.filter(item => !item.carriedOver);
  const arrears = payments.filter(item => item.carriedOver);
  const summary = cashflowMonthSummary(month, store.banks).totals;
  const status = summary?.status ?? { received: 0, receivable: 0, paid: 0, payable: 0 };
  const activeBanks = store.banks.filter(bank => bank.status !== "cancelado");
  const goals = [...store.goals].sort((a, b) => (b.savedAmount / (b.targetAmount || 1)) - (a.savedAmount / (a.targetAmount || 1))).slice(0, 3);

  const horizon = surplusProjectionHorizon(store.cashflowMonths, store.banks, store.selectedMonth);
  const projection = buildBalanceProjection(store.cashflowMonths, store.banks, store.selectedMonth, Math.max(horizon, 5), true).slice(0, 6);
  const projectionEnd = projection.at(-1);
  const projectionTotal = projectionEnd?.forecast ?? projectionEnd?.planned ?? 0;

  const projValues = projection.map(p => p.forecast ?? p.planned ?? 0);
  const projMin = Math.min(0, ...projValues), projSpan = Math.max(1, ...projValues) - projMin;
  const monthName = month.month.toLocaleLowerCase("pt-BR");
  const barItems = useMemo<MoneyBarItem[]>(() => [
    ...(surplus > 0 ? [{ label: "Sobra prevista", value: surplus, color: SURPLUS_COLOR, kind: "surplus" as const }] : []),
    ...categories.map(item => ({ ...item, kind: "expense" as const })),
  ], [categories, surplus]);
  const first = (displayName || "").trim().split(/\s+/)[0];
  const advisorMode = useAdvisorMode();
  const advisor = useMemo(() => buildAdvisorPlan({ months: store.cashflowMonths, banks: store.banks, creditors: store.creditors, goals: store.goals, monthIndex: store.selectedMonth, mode: advisorMode }),
    [store.cashflowMonths, store.banks, store.creditors, store.goals, store.selectedMonth, advisorMode]);
  const advice = advisor?.allocations.slice(0, 3) ?? [];
  const lesson = advisor ? pickLesson(advisor.tags, dayNumber()) : null;

  return (
    <div className="hm">
      <header className="hm-top">
        <div className="hm-lead">
          <h1 className="hm-hi">{greeting()}{first ? `, ${first}` : ""}</h1>
          <p className="hm-what">{negative ? `Falta para fechar ${monthName}` : `${FINANCE_TERMS.forecastSurplus.label} em ${monthName}`}<Hint text={FINANCE_TERMS.forecastSurplus.hint} /></p>
          <p className={cn("hm-figure", negative && "is-negative")}><Money value={Math.abs(surplus)} /></p>
          <Delta now={surplus} before={prevSurplus} />
        </div>
        <div className="hm-side">
          <div className="hm-period" role="group" aria-label="Mês de referência">
            <button type="button" aria-label="Mês anterior" disabled={store.selectedMonth <= 0} onClick={() => selectMonth(store.selectedMonth - 1)}><ChevronLeft size={18} aria-hidden /></button>
            <label className="sr-only" htmlFor="sb-month">Mês de referência</label>
            <select id="sb-month" value={store.selectedMonth} onChange={event => selectMonth(Number(event.target.value))}>{store.cashflowMonths.map((item, index) => <option key={`${item.month}-${item.year}`} value={index}>{item.month} {item.year}</option>)}</select>
            <button type="button" aria-label="Próximo mês" disabled={store.selectedMonth >= store.cashflowMonths.length - 1} onClick={() => selectMonth(store.selectedMonth + 1)}><ChevronRight size={18} aria-hidden /></button>
          </div>
          <dl className="hm-status">
            <div>
              <dt>{FINANCE_TERMS.monthIncome.label}<Hint text={FINANCE_TERMS.monthIncome.hint} /></dt>
              <dd><Money value={income} /></dd>
              <span className="hm-track" aria-hidden><i className="is-income" style={{ width: `${income > 0 ? Math.min(100, status.received / income * 100) : 0}%` }} /></span>
              <small>Recebido {money(status.received)}<br />A receber {money(status.receivable)}</small>
            </div>
            <div>
              <dt>{FINANCE_TERMS.monthOutflow.label}<Hint text={FINANCE_TERMS.monthOutflow.hint} /></dt>
              <dd><Money value={outflow} /></dd>
              <span className="hm-track" aria-hidden><i className="is-outflow" style={{ width: `${outflow > 0 ? Math.min(100, status.paid / outflow * 100) : 0}%` }} /></span>
              <small>Pago {money(status.paid)}<br /><Link to="/lancamentos#vencimentos">Falta pagar {money(status.payable)} em {monthPayments.length} {monthPayments.length === 1 ? "conta" : "contas"}</Link></small>
            </div>
          </dl>
        </div>
      </header>

      <GettingStarted />
      {arrears.length > 0 && <Link to="/lancamentos#vencimentos" className="hm-arrears"><strong>{arrears.length} {arrears.length === 1 ? "fatura atrasada" : "faturas atrasadas"} de meses anteriores</strong><span>{money(arrears.reduce((sum, item) => sum + cents(item.amount), 0) / 100)}</span></Link>}

      {barItems.length > 0 ? <MoneyBar items={barItems} income={income} outflow={outflow} /> : <p className="hm-empty hm-bar-empty">Lance sua renda e suas contas de {monthName} para ver o caminho do dinheiro.</p>}

      <div className="hm-grid">
        <section className="hm-panel hm-advice" aria-labelledby="hm-advice-title">
          <PanelHead id="hm-advice-title" title={negative ? `Como fechar ${monthName}` : "O que fazer com a sobra"} to={negative ? "/lancamentos" : "/planos/consultor"} action={negative ? "Revisar saídas" : "Abrir o Consultor"} />
          {!negative && advice.length > 0
            ? <ul className="hm-rows">{advice.map(item => <li key={item.name}><span>{item.name}</span><strong>{money(item.amount)}</strong></li>)}</ul>
            : <p className="hm-text">{health.hasRecords ? (health.tips[0] ?? "Seu indicador está estável. Continue acompanhando.") : "Lance sua renda e suas contas para receber dicas."}</p>}
          {!negative && (advisor?.allocations.length ?? 0) > advice.length && <p className="hm-note">E mais {advisor!.allocations.length - advice.length} no Consultor{advisorMode === "dabasir" ? ", modo Dabasir" : ""}.</p>}
          {lesson && <p className="hm-lesson">{lesson.idea} <cite>{lesson.author ? lesson.book : "Princípio"}</cite></p>}
        </section>

        <OverviewDebtCard banks={store.banks} creditors={store.creditors} month={month} showHealth={false} />

        <section className="hm-panel hm-health" aria-label="Saúde financeira"><ProposalHealthScore /></section>

        <section className="hm-panel hm-cards" aria-labelledby="hm-cards-title">
          <PanelHead id="hm-cards-title" title="Cartões" to="/cartoes" action="Ver todos" />
          {activeBanks.length ? <ul className="hm-wallet">
            {activeBanks.slice(0, 4).map(bank => {
              const used = bank.limitTotal > 0 ? Math.min(100, bank.limitUsed / bank.limitTotal * 100) : 0;
              const hex = cardColorFor(bank).hex;
              return <li key={bank.id} style={{ background: hex, color: inkOn(hex) }}>
                <Link to="/cartoes">
                  <span className="hm-card-name"><strong>{bank.name}</strong><b>{money(bank.limitUsed)}</b></span>
                  <span className="hm-card-meter" role="meter" aria-label={`Limite usado de ${bank.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}><i style={{ width: `${used}%` }} /></span>
                  <small>{Math.round(used)}% do limite de {money(bank.limitTotal)}</small>
                </Link>
              </li>;
            })}
          </ul> : <p className="hm-empty">Nenhum cartão cadastrado.</p>}
        </section>

        <section className="hm-panel hm-goals" aria-labelledby="hm-goals-title">
          <PanelHead id="hm-goals-title" title="Objetivos" to="/planos" action="Ver todos" />
          {goals.length ? <ul>
            {goals.map(goal => {
              const pct = goal.targetAmount > 0 ? Math.min(100, goal.savedAmount / goal.targetAmount * 100) : 0;
              return <li key={goal.id}>
                <span className="hm-goal-name"><strong>{goal.title}</strong><b>{Math.round(pct)}%</b></span>
                <span className="hm-track" aria-hidden><i style={{ width: `${pct}%` }} /></span>
                <small>{money(goal.savedAmount)} de {money(goal.targetAmount)}</small>
              </li>;
            })}
          </ul> : <p className="hm-empty">Crie um objetivo em Planos.</p>}
        </section>

        <section className="hm-panel hm-forecast" aria-labelledby="hm-forecast-title">
          <div className="hm-panel-head"><h2 id="hm-forecast-title">Próximos meses<Hint text="Soma das sobras previstas a partir do mês selecionado. Meses sem lançamentos usam a média dos três últimos. Não é dinheiro guardado." /></h2></div>
          <p className={cn("hm-forecast-total", projectionTotal < 0 && "text-expense")}><Money value={projectionTotal} /></p>
          <p className="hm-note">acumulado previsto até {projectionEnd?.label ?? month.month}</p>
          <ol className="hm-bars">
            {projection.map(p => {
              const value = p.forecast ?? p.planned ?? 0, estimated = p.source === "Média estimada";
              return <li key={p.label} title={`${p.label}: ${money(value)}${estimated ? " (média estimada)" : ""}`}>
                <span className="hm-bar-area"><i className={cn(value < 0 && "is-negative", estimated && "is-estimate")} style={{ height: `${Math.abs(value) / projSpan * 100}%`, bottom: `${(Math.min(0, value) - projMin) / projSpan * 100}%` }} /></span>
                <span className="sr-only">{money(value)}{estimated ? ", média estimada" : ""}</span><small>{p.label.split(" ")[0]}</small>
              </li>;
            })}
          </ol>
          {projection.some(p => p.source === "Média estimada") && <p className="hm-note hm-key"><i aria-hidden /> estimado pela média</p>}
        </section>
      </div>

      <DashboardDisclosure title="Relatórios" description="Cobertura da renda e assinaturas anuais">
        <div className="sc-stack"><IncomeCoverage /><Suspense fallback={null}><AnnualSubscriptionsCard /></Suspense></div>
      </DashboardDisclosure>
      <p className="hm-foot">Valores do mês {monthNumber(month.month).toString().padStart(2, "0")}/{month.year}. Previsões não são saldo no banco.</p>
    </div>
  );
}
