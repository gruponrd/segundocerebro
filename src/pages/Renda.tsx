import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { money } from "@/lib/planningTools";
import { useFinanceStore } from "@/stores/financeStore";
import { Button } from "@/components/ui/button";
import { IncomeSourceEditor } from "@/components/IncomeSourceEditor";
import { incomeTotals } from "@/lib/incomeSources";
import { FINANCE_TERMS } from "@/lib/financeCalculations";
import { PageHeader } from "@/components/PageHeader";
import { IdealIncomeCard } from "@/components/IdealIncomeCard";

/** Renda fixa cadastrada: base de planejamento. O que entra em cada mês fica no Fluxo (Renda do mês). */
export default function RendaPage() {
  const store = useFinanceStore();
  const totals = incomeTotals(store.incomeSources);
  const month = store.currentCashflow;

  return (
    <div className="page-container sc-stack">
      <PageHeader title="Renda fixa" description="Suas fontes de renda com bruto e descontos. É a base para planos e simulações; o que entra em cada mês é lançado no Fluxo." actions={
        <Button variant="outline" size="sm" className="gap-1" onClick={() => store.addIncomeSource("Nova fonte", 0)}><Plus className="h-4 w-4" aria-hidden /> Adicionar fonte</Button>
      } />

      <dl className="sc-stat-row">
        <div><dt>{FINANCE_TERMS.fixedIncome.label} (líquida)</dt><dd className="text-money text-income">{money(totals.net)}</dd></div>
        <div><dt>{FINANCE_TERMS.monthIncome.label} ({month.month.toLocaleLowerCase("pt-BR")})</dt><dd className="text-money">{money(store.totalIncome)}</dd></div>
        <div><dt>{FINANCE_TERMS.forecastSurplus.label} ({month.month.toLocaleLowerCase("pt-BR")})</dt><dd className={`text-money ${store.expectedBalance < 0 ? "text-expense" : "text-income"}`}>{money(store.expectedBalance)}</dd></div>
      </dl>
      <p className="sc-note">A renda do mês e a sobra prevista vêm dos lançamentos do Fluxo e são as mesmas do Início. <Link to="/lancamentos" className="text-primary underline underline-offset-2">Abrir o fluxo do mês</Link></p>

      <section className="sc-panel" aria-labelledby="income-sources-title">
        <div className="sc-panel-head"><div><h2 id="income-sources-title">Fontes de renda</h2><p>Informe o bruto e os descontos para obter o líquido. Valores antigos continuam líquidos até você detalhá-los.</p></div></div>
        <div className="space-y-3">
          {store.incomeSources.length === 0 && <p className="sc-empty">Adicione sua primeira fonte de renda.</p>}
          {store.incomeSources.map((src) => (
            <IncomeSourceEditor key={src.id} source={src} onRemove={() => store.removeIncomeSource(src.id)} onUpdate={(updates) => store.updateIncomeSource(src.id, updates)} />
          ))}
        </div>
        {store.incomeSources.length > 0 && (
          <dl className="sc-debt-split">
            <div><dt>Bruto informado</dt><dd>{money(totals.gross)}</dd></div>
            <div><dt>Descontos</dt><dd>− {money(totals.deductions)}</dd></div>
            <div><dt><strong>Total líquido por mês</strong></dt><dd className="text-income"><strong>{money(totals.net)}</strong></dd></div>
          </dl>
        )}
      </section>

      <IdealIncomeCard />

      <p className="sc-note">A meta de faturamento do ano e o total recebido ficam em <Link to="/faturamento" className="text-primary underline underline-offset-2">Faturamento</Link>.</p>
    </div>
  );
}
