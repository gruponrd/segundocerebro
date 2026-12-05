import { useMemo, useState } from "react";
import { CalendarDays, ListChecks, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/planningTools";
import { normalizeDebtPlan, simulateDebtPlan, type DebtStrategy } from "@/lib/debtActionPlan";
import { suggestDebtActions } from "@/lib/debtSuggestions";
import { DebtNextSteps } from "@/components/DebtNextSteps";
import { useFinanceStore } from "@/stores/financeStore";

const strategies: { id: DebtStrategy; name: string; description: string }[] = [
  { id: "smallest", name: "Menores primeiro", description: "Começa pelos menores saldos de credores." },
  { id: "interest", name: "Juros maiores", description: "Começa pelas taxas informadas mais altas." },
  { id: "custom", name: "Minha prioridade", description: "Você escolhe o primeiro credor." },
];
function label(period: number) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1)));
}
function shortLabel(period: number) {
  return new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1))).replace(".", "");
}

/** Plano de quitação em três passos: o que fazer neste mês, o cenário escolhido e a evolução mês a mês.
 * Tudo é simulação: nada é pago nem alterado até o usuário salvar o plano ou registrar pagamentos. */
export function DebtActionPlan() {
  const store = useFinanceStore();
  const [draft, setDraft] = useState(() => store.debtPlan);
  const [amount, setAmount] = useState(() => store.debtPlan.monthlyExtra ? String(store.debtPlan.monthlyExtra).replace(".", ",") : "");
  const [error, setError] = useState("");
  const cleaned = amount.trim();
  const valid = !cleaned || /^\d+(?:[.,]\d{1,2})?$/.test(cleaned);
  const number = cleaned ? Number(cleaned.replace(",", ".")) : 0;
  const amountValid = valid && Number.isFinite(number) && number <= 999999999;
  const scenarioSettings = useMemo(() => normalizeDebtPlan({ ...draft, monthlyExtra: amountValid ? number : 0 }), [draft, amountValid, number]);
  const scenario = useMemo(() => simulateDebtPlan(store.banks, store.creditors, scenarioSettings), [store.banks, store.creditors, scenarioSettings]);
  const comparisons = useMemo(() => strategies.slice(0, 2).map(strategy => ({ ...strategy, result: simulateDebtPlan(store.banks, store.creditors, { ...scenarioSettings, strategy: strategy.id }) })), [store.banks, store.creditors, scenarioSettings]);
  const advice = useMemo(() => suggestDebtActions(store.cashflowMonths, store.banks, store.creditors, store.safetyMargin), [store.cashflowMonths, store.banks, store.creditors, store.safetyMargin]);
  const first = scenario.steps.find(step => step.allocations.length > 0 || step.scheduled > 0);
  const firstTarget = scenario.steps.find(step => step.allocations.length)?.allocations[0]?.name;
  const last = scenario.steps.at(-1);
  const activeCreditors = store.creditors.filter(c => c.totalDebt > c.amountPaid);
  const saved = JSON.stringify(scenarioSettings) === JSON.stringify(normalizeDebtPlan(store.debtPlan));
  const suggestion = advice.suggestedExtra > 0 && advice.priority ? { extra: advice.suggestedExtra, priority: advice.priority } : null;
  const usingSuggestion = !!suggestion && scenarioSettings.strategy === "custom" && scenarioSettings.priorityId === suggestion.priority.id && scenarioSettings.monthlyExtra === suggestion.extra;
  const peak = Math.max(1, ...scenario.steps.map(step => step.remaining));

  const save = () => {
    if (!amountValid) { setError("Informe um valor positivo com até duas casas decimais."); return; }
    if (draft.strategy === "custom" && activeCreditors.length && !activeCreditors.some(c => c.id === draft.priorityId)) { setError("Escolha um credor para começar pela sua prioridade."); return; }
    store.saveDebtPlan(scenarioSettings); setError("");
  };
  const useSuggestion = () => {
    if (!suggestion) return;
    setAmount(String(suggestion.extra).replace(".", ","));
    setDraft({ ...draft, strategy: "custom", priorityId: suggestion.priority.id });
    setError("");
  };

  return <section aria-labelledby="debt-plan-title" className="dv-plan">
    <header className="dv-plan-head">
      <div><h2 id="debt-plan-title">Plano de quitação</h2><p>Simulação feita com o que está cadastrado. Seus pagamentos só mudam quando você os registra.</p></div>
      <span className="dv-chip">Simulação</span>
    </header>

    {/* Resumo do cenário atual: a primeira coisa que se lê no plano */}
    <dl className="dv-plan-summary">
      <div><dt>Em aberto hoje</dt><dd>{money(scenario.initial)}</dd></div>
      <div><dt>Adicional mensal</dt><dd>{amountValid ? money(scenarioSettings.monthlyExtra) : "—"}</dd></div>
      <div className="is-key"><dt>Quitação estimada</dt><dd className="first-letter:uppercase">{!amountValid ? "—" : scenario.finishPeriod !== null ? label(scenario.finishPeriod) : scenarioSettings.monthlyExtra === 0 && scenario.creditors > 0 ? "Defina um adicional" : "Não calculada"}</dd></div>
      <div><dt>Primeiro a quitar</dt><dd>{firstTarget ?? "—"}</dd></div>
    </dl>
    {!saved && amountValid && <p className="dv-note">Você está vendo uma prévia com alterações ainda não salvas.</p>}

    <ol className="dv-steps">
      <li>
        <h3><span>1</span>Este mês</h3>
        <DebtNextSteps />
        {suggestion && <div className="dv-apply">
          <p>Sugestão: até <strong>{money(suggestion.extra)}</strong> por mês para <strong>{suggestion.priority.name}</strong>.</p>
          <Button type="button" variant="secondary" onClick={useSuggestion} disabled={usingSuggestion}><Wand2 className="h-4 w-4 mr-2" aria-hidden />{usingSuggestion ? "Sugestão em uso no cenário" : "Usar no meu cenário"}</Button>
        </div>}
      </li>

      <li>
        <h3><span>2</span>Monte seu cenário</h3>
        {scenario.initial === 0 && activeCreditors.length === 0 ? <p className="dv-empty">Nenhuma dívida em aberto encontrada. Cadastre parcelas em Cartões ou credores nesta página para montar seu plano.</p> : <>
          <div className="dv-scenario">
            <div className="dv-field">
              <label htmlFor="debt-plan-extra">Valor adicional por mês (R$)</label>
              <Input id="debt-plan-extra" inputMode="decimal" placeholder="Ex.: 300,00" value={amount} onChange={event => { setAmount(event.target.value); setError(""); }} aria-describedby="debt-extra-hint" />
              <p id="debt-extra-hint">Além das contas e parcelas já previstas. Vai só para credores; confirme seu saldo bancário.</p>
            </div>
            <fieldset>
              <legend>Como priorizar os credores?</legend>
              <div className="dv-options">{strategies.map(item => <label key={item.id} className={draft.strategy === item.id ? "is-on" : undefined}>
                <span><input type="radio" name="debt-strategy" checked={draft.strategy === item.id} onChange={() => { setDraft({ ...draft, strategy: item.id }); setError(""); }} />{item.name}</span>
                <small>{item.description}</small>
              </label>)}</div>
              {draft.strategy === "custom" && <label className="dv-select">Primeiro credor<select value={draft.priorityId} onChange={event => { setDraft({ ...draft, priorityId: event.target.value }); setError(""); }}><option value="">Selecione um credor</option>{activeCreditors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            </fieldset>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {!amountValid && <p role="alert" className="text-sm text-destructive">Informe um valor positivo com até duas casas decimais.</p>}
          <div className="dv-save">
            <Button onClick={save} disabled={!store.cloudReady || store.localRecoveryAvailable || store.syncStatus === "conflict" || (saved && amountValid)}><ListChecks className="h-4 w-4 mr-2" />{saved && amountValid ? "Sem alterações" : "Salvar plano"}</Button>
            <span>Alterar uma opção atualiza a prévia; salvar guarda suas escolhas na conta.</span>
          </div>
          {amountValid && scenarioSettings.monthlyExtra > 0 && <div className="dv-compare">
            {comparisons.map(item => <div key={item.id} className={scenarioSettings.strategy === item.id ? "is-on" : undefined}>
              <p><strong>{item.name}</strong></p>
              <p className="first-letter:uppercase">{item.result.finishPeriod !== null ? `Quitação: ${label(item.result.finishPeriod)}` : "Sem data de quitação calculável"}</p>
              <small>{item.result.steps.find(step => step.allocations.length)?.allocations[0]?.name ? `Começa por ${item.result.steps.find(step => step.allocations.length)!.allocations[0].name}` : "Sem credor para receber o adicional."}</small>
            </div>)}
            <p className="dv-note">As estratégias podem ter a mesma data: as taxas ajudam a definir a ordem, mas juros futuros não são acrescentados.</p>
          </div>}
        </>}
      </li>

      <li>
        <h3><span>3</span>Mês a mês</h3>
        {scenario.initial === 0 ? <p className="dv-empty">Sem saldo para acompanhar.</p> : !amountValid ? <p className="dv-empty">Corrija o valor adicional para ver a evolução.</p> : <>
          <div className="dv-next">
            <CalendarDays aria-hidden />
            <div><p className="dv-next-title">Seu próximo passo</p>
              {first ? <><p className="first-letter:uppercase">{label(first.period)}: {first.scheduled > 0 ? `${money(first.scheduled)} em parcelas previstas.` : "Sem parcelas previstas neste mês."}</p>{first.allocations.map((item, index) => <p key={`${item.name}-${index}`}>Simular {money(item.amount)} para {item.name}{item.cleared ? " · saldo estimado quitado" : ""}.</p>)}</> : <p>Defina um adicional mensal ou confira os vencimentos para formar um plano.</p>}
            </div>
          </div>
          {scenario.steps.length > 1 && <div className="dv-timeline" role="img" aria-label={`Saldo estimado por mês: ${scenario.steps.map(step => `${label(step.period)} ${money(step.remaining)}`).join("; ")}`}>
              {scenario.steps.map((step, index) => <span key={step.period} title={`${label(step.period)}: ${money(step.remaining)}`}>
                <i style={{ height: `${Math.max(2, step.remaining / peak * 100)}%` }} className={step.extra > 0 ? "has-extra" : undefined} />
                {(index === 0 || index === scenario.steps.length - 1 || scenario.steps.length <= 12) && <small>{shortLabel(step.period)}</small>}
              </span>)}
            </div>}
            {scenario.steps.length > 0 && <>
            <p className="dv-note">Saldo estimado ao fim de cada mês{scenario.steps.some(step => step.extra > 0) ? "; em destaque, meses com adicional para credores" : ""}. Ao final da simulação: {last ? money(last.remaining) : "—"}.</p>
            <details className="dv-table">
              <summary>Ver tabela ({scenario.steps.length} {scenario.steps.length === 1 ? "mês" : "meses"})</summary>
              <div><table><thead><tr><th>Mês</th><th>Parcelas previstas</th><th>Adicional simulado</th><th>Saldo estimado</th></tr></thead>
                <tbody>{scenario.steps.map(step => <tr key={step.period}><th scope="row">{label(step.period)}</th><td>{money(step.scheduled)}</td><td>{money(step.extra)}</td><td>{money(step.remaining)}</td></tr>)}</tbody></table></div>
            </details>
          </>}
        </>}
      </li>
    </ol>

    {scenario.initial > 0 && <footer className="dv-plan-notes">
      {scenario.unscheduledCount > 0 && <p className="dv-warning">{scenario.unscheduledCount} {scenario.unscheduledCount === 1 ? "parcela está atrasada ou sem data válida" : "parcelas estão atrasadas ou sem data válida"} ({money(scenario.unscheduled)}). Elas permanecem no saldo e não são abatidas automaticamente.</p>}
      {scenario.unknownRates > 0 && <p>{scenario.unknownRates} {scenario.unknownRates === 1 ? "credor não tem taxa informada" : "credores não têm taxa informada"}; na ordem por juros, {scenario.unknownRates === 1 ? "ele fica" : "eles ficam"} depois dos credores com taxa conhecida.</p>}
      <p>O adicional vai só para credores. Juros futuros e descontos não entram; as datas são estimativas.{!scenario.finishPeriod ? " A simulação cobre até 60 meses; pode não haver quitação nesse intervalo ou faltarem dados para calculá-la." : ""}</p>
    </footer>}
  </section>;
}
