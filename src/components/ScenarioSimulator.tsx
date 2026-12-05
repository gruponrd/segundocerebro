import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money, projectScenario } from "@/lib/planningTools";
import { cn } from "@/lib/utils";

const EMPTY = { purchase: "", installments: "1", incomeChange: "", expenseReduction: "", startingBalance: "" };

/** "E se…?": compara a projeção atual com hipóteses. Não cria lançamentos. */
export function ScenarioSimulator() {
  const store = useFinanceStore();
  const [form, setForm] = useState(EMPTY);
  const [startIndex, setStartIndex] = useState(String(store.selectedMonth));
  const rows = useMemo(() => projectScenario(store.cashflowMonths, store.banks, {
    startIndex: Number(startIndex), purchase: Number(form.purchase), installments: Number(form.installments),
    incomeChange: Number(form.incomeChange), expenseReduction: Number(form.expenseReduction), startingBalance: Number(form.startingBalance),
  }), [store.cashflowMonths, store.banks, form, startIndex]);
  const final = rows[rows.length - 1];
  const worst = rows.length ? Math.min(...rows.map(row => row.simulated)) : 0;
  const affected = Number(form.purchase) > 0 || Number(form.incomeChange) !== 0 || Number(form.expenseReduction) > 0;
  const hasEntries = store.cashflowMonths.slice(Number(startIndex)).some(m => m.incomes.length || m.expenses.length) || rows.some(row => row.net !== 0);
  const outsideHorizon = Math.max(0, Number(form.installments) - rows.filter(row => row.purchaseInstallment).length);
  const field = (key: keyof typeof EMPTY, label: string, extra: Partial<React.ComponentProps<typeof Input>> = {}) =>
    <label className="sc-field"><span>{label}</span><Input type="number" step="0.01" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} {...extra} /></label>;

  return (
    <section className="sc-panel" aria-labelledby="scenario-title">
      <div className="sc-panel-head">
        <div><h2 id="scenario-title">E se…?</h2><p>Teste uma compra, uma mudança de renda ou um corte de gastos antes de decidir. Nada vira lançamento.</p></div>
      </div>
      <div className="sc-scenario">
        <div className="sc-scenario-form">
          <label className="sc-field"><span>Começar em</span>
            <Select value={startIndex} onValueChange={setStartIndex}><SelectTrigger aria-label="Mês inicial da simulação"><SelectValue /></SelectTrigger>
              <SelectContent>{store.cashflowMonths.map((m, i) => <SelectItem key={`${m.month}-${m.year}`} value={String(i)}>{m.month} {m.year}</SelectItem>)}</SelectContent></Select>
          </label>
          {field("startingBalance", "Saldo inicial (R$)", { placeholder: "0,00" })}
          <div className="sc-field-pair">
            {field("purchase", "Compra (R$)", { min: "0", placeholder: "0,00" })}
            <label className="sc-field"><span>Parcelas</span><Select value={form.installments} onValueChange={value => setForm({ ...form, installments: value })}><SelectTrigger aria-label="Parcelas da simulação"><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 36 }, (_, i) => <SelectItem key={i} value={String(i + 1)}>{i + 1}x</SelectItem>)}</SelectContent></Select></label>
          </div>
          {field("incomeChange", "Mudança de renda por mês (R$)", { placeholder: "Ex.: 300 ou -300" })}
          {field("expenseReduction", "Corte de gastos por mês (R$)", { min: "0", placeholder: "0,00" })}
          <Button variant="outline" className="w-full gap-2" onClick={() => setForm(EMPTY)}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Limpar</Button>
        </div>

        <div className="sc-scenario-result">
          <dl className="sc-stat-row" aria-live="polite">
            <div><dt>Sem mudanças, no fim</dt><dd className="text-money">{money(final?.baseline ?? 0)}</dd></div>
            <div><dt>Com as hipóteses</dt><dd className={cn("text-money", (final?.simulated ?? 0) < 0 ? "text-expense" : "text-income")}>{money(final?.simulated ?? 0)}</dd></div>
            <div><dt>Diferença</dt><dd className={cn("text-money", (final?.simulated ?? 0) < (final?.baseline ?? 0) ? "text-expense" : "text-income")}>{money((final?.simulated ?? 0) - (final?.baseline ?? 0))}</dd></div>
          </dl>
          <p className={cn("sc-callout", hasEntries && affected && worst < 0 && "is-negative")}>
            {!hasEntries ? "Ainda não há lançamentos para projetar. Cadastre receitas e despesas em Lançamentos." : !affected ? "Preencha uma hipótese para comparar." : worst < 0 ? `O acumulado fica negativo, chegando a ${money(worst)}. Veja o mês na tabela.` : worst < store.safetyMargin ? `O menor acumulado é ${money(worst)}, abaixo da sua margem de segurança (${money(store.safetyMargin)}).` : `O menor acumulado é ${money(worst)} e respeita sua margem de segurança.`}
          </p>
          <div className="sc-table-wrap">
            <table className="sc-table">
              <caption className="sr-only">Acumulado por mês, com e sem as hipóteses</caption>
              <thead><tr><th>Mês</th><th>Sem mudanças</th><th>Com hipóteses</th><th>Parcela da compra</th></tr></thead>
              <tbody>{rows.map(row => <tr key={row.fullLabel}><th scope="row">{row.label}</th><td>{money(row.baseline)}</td><td className={row.simulated < 0 ? "text-expense" : "text-income"}>{money(row.simulated)}</td><td>{row.purchasePayment ? money(row.purchasePayment) : "—"}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="sc-note">Acumulado a partir do saldo inicial informado, não é o saldo do banco. Compra sem juros; o corte de gastos vale só para saídas fora do cartão.</p>
          {Number(form.purchase) > 0 && outsideHorizon > 0 && <p role="status" className="sc-note text-expense">{outsideHorizon} parcela(s) caem em meses ainda não cadastrados e ficam fora da comparação.</p>}
        </div>
      </div>
    </section>
  );
}
