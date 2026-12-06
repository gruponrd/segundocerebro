import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { CashflowEntries, SmartEntryPanel } from "@/components/CashflowWorkspace";
import { CashflowDueDates } from "@/components/CashflowDueDates";
import { NextPaymentCard } from "@/components/NextPaymentCard";
import { PeriodPicker } from "@/components/PeriodPicker";
import { cashflowMonthSummary } from "@/lib/cashflowMonthSummary";
import { INSTALLMENT_CLOSING_DAY } from "@/lib/installmentDates";
import { money } from "@/lib/planningTools";
import { SurplusSparkline } from "@/overview-proposal/SurplusSparkline";
import { FINANCE_TERMS } from "@/lib/financeCalculations";
import { useFinanceStore } from "@/stores/financeStore";
/* Cores dos cards do Fluxo (--analysis-*): antes vinham só com o resumo do mês, que saiu desta página. */
import "@/components/monthly-cashflow-trend.css";
import "@/styles/pages/flow.css";
import "@/styles/pages/analysis.css";

export default function AnalysisPreview() {
  const { cashflowMonths, selectedMonth, setSelectedMonth, banks } = useFinanceStore();
  const month = cashflowMonths[selectedMonth];
  const { totals, invalid } = cashflowMonthSummary(month, banks);
  const balance = totals ? Math.round((totals.income - totals.cost) * 100) / 100 : null;
  const balanceTone = balance === null || balance === 0 ? undefined : balance > 0 ? "text-income" : "text-expense";
  const liveBalance = totals ? Math.round((totals.status.received - totals.cost) * 100) / 100 : null;
  return <div className="analysis-page">
    <div className="analysis-title">
      <h2 className="sr-only">Fluxo do mês</h2>
      <PeriodPicker months={cashflowMonths} selected={selectedMonth} onChange={setSelectedMonth} />
    </div>
    <div className="analysis-totals" role="group" aria-label="Resumo do mês" aria-live="polite">
      <dl className="analysis-metric analysis-balance">
        <dt>{FINANCE_TERMS.forecastSurplus.label}</dt>
        <dd className={balanceTone}>
          {invalid ? "Indisponível" : balance === null ? "Sem lançamentos" : money(balance)}
        </dd>
      </dl>
      <div className="income analysis-income">
        <dl className="analysis-metric">
          <dt><ArrowDownLeft size={15} aria-hidden="true" />{FINANCE_TERMS.monthIncome.label}</dt>
          <dd>{totals ? money(totals.income) : "—"}</dd>
        </dl>
        <dl className="analysis-income-breakdown" aria-label="Recebimentos do mês">
          <div>
            <dt>Já recebido</dt>
            <dd>{totals ? money(totals.status.received) : "—"}</dd>
          </div>
          <div>
            <dt>Falta receber</dt>
            <dd>{totals ? money(totals.status.receivable) : "—"}</dd>
          </div>
        </dl>
      </div>
      <div className="cost analysis-income analysis-outflow">
        <dl className="analysis-metric">
          <dt><ArrowUpRight size={15} aria-hidden="true" />{FINANCE_TERMS.monthOutflow.label}</dt>
          <dd>{totals ? money(totals.cost) : "—"}</dd>
        </dl>
        <dl className="analysis-income-breakdown" aria-label="Pagamentos do mês">
          <div>
            <dt>Já pago</dt>
            <dd>{totals ? money(totals.status.paid) : "—"}</dd>
          </div>
          <div>
            <dt>Falta pagar</dt>
            <dd>{totals ? money(totals.status.payable) : "—"}</dd>
          </div>
        </dl>
      </div>
    </div>
    <Link className="analysis-dues-jump" to={{ hash: "#vencimentos" }}>
      Ir para vencimentos e atrasos <ArrowDownLeft size={15} aria-hidden="true" />
    </Link>
    <div className="analysis-layout">
      <section className="analysis-chart-panel analysis-cashflow-trend" aria-labelledby="cashflow-trend-title">
        <h2 id="cashflow-trend-title">Entradas, saídas e saldo</h2>
        {month && <SurplusSparkline key={`${month.month}-${month.year}`} month={month} months={cashflowMonths} banks={banks} />}
        {liveBalance !== null && <dl className="analysis-live-line">
          <dt>Saldo agora <small>o que já entrou menos todas as saídas do mês</small></dt>
          <dd className={liveBalance < 0 ? "text-expense" : liveBalance > 0 ? "text-income" : undefined}>{money(liveBalance)}</dd>
        </dl>}
        <p className="analysis-note"><Wallet size={14} aria-hidden="true" />
          <span>{!!totals?.cards && `As saídas já incluem ${money(totals.cards)} em parcelas. `}{`Parcelas que vencem até o dia ${INSTALLMENT_CLOSING_DAY} contam no mês anterior.`}</span>
        </p>
      </section>
      <CashflowDueDates />
      <CashflowEntries presentation="ledger" />
      <div className="analysis-next">
        <NextPaymentCard months={cashflowMonths} banks={banks} />
      </div>
      <SmartEntryPanel proposal />
    </div>
  </div>;
}
