import { useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinanceStore } from "@/stores/financeStore";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_CAREER_PLAN, MIN_COVERED_MONTHS, careerPeriodLabel, careerProjection, fixedCostsFromFlow, hasInsurance, type CareerPlan } from "@/lib/careerTransition";
import { money } from "@/lib/planningTools";

type Draft = Record<keyof CareerPlan, string>;
const draftOf = (p: CareerPlan): Draft => Object.fromEntries(Object.entries(p).map(([key, value]) => [key, String(value).replace(".", ",")])) as Draft;
type Field = { key: keyof CareerPlan; label: string; help: string; max?: number; integer?: boolean };
const fields: Field[] = [
  { key: "savings", label: "Quanto tenho guardado hoje", help: "Dinheiro disponível para a saída, sem o salário deste mês que ainda vai entrar: o mês atual já entra no cálculo como mês de trabalho." },
  { key: "severance", label: "Rescisão líquida estimada", help: "Valor que espera receber uma única vez no mês da saída. Se não souber, informe zero." },
  { key: "currentIncome", label: "Renda líquida mensal enquanto trabalho", help: "O que entra por mês enquanto continuar no emprego. Deixa de entrar no mês da saída." },
  { key: "monthlyExpenses", label: "Custos fixos do mês", help: "Ainda não há saídas lançadas no Fluxo. Informe aqui luz, água, internet, aluguel e o que mais se paga todo mês fora dos cartões. Quando houver lançamentos manuais no Fluxo, eles passam a ser usados." },
  { key: "insuranceAmount", label: "Parcela do seguro-desemprego", help: "Valor estimado de cada parcela. Use zero para calcular sem o seguro." },
  { key: "insuranceInstallments", label: "Número de parcelas do seguro", help: "De 3 a 5, conforme o tempo de trabalho. Confirme no gov.br.", max: 5, integer: true },
  { key: "insuranceDelay", label: "Meses até a primeira parcela", help: "Zero se cair no mês da saída; 1 se cair no mês seguinte, o mais comum.", max: 12, integer: true },
  { key: "newIncome", label: "Renda de uma nova atividade (opcional)", help: "Só entra fora dos meses de seguro. Use zero se não houver.", },
  { key: "newIncomeDelay", label: "Meses até essa renda começar", help: "Zero significa no mês da saída.", max: 24, integer: true },
];
/* A nova atividade é opcional: seus campos ficam recolhidos. */
const optionalKeys: (keyof CareerPlan)[] = ["newIncome", "newIncomeDelay"];
const mainFields = fields.filter(field => !optionalKeys.includes(field.key));
const optionalFields = fields.filter(field => optionalKeys.includes(field.key));

function parseDraft(draft: Draft, previous: CareerPlan, needsFixed: boolean): CareerPlan | null {
  /* "Meses de reserva" não é mais usado no cálculo; o valor guardado fica como estava. */
  const result = { ...previous } as CareerPlan;
  for (const field of fields) {
    const raw = draft[field.key].trim().replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value > (field.max ?? 99999999) || (field.integer && !Number.isInteger(value))) return null;
    result[field.key] = value;
  }
  return !needsFixed || result.monthlyExpenses > 0 ? result : null;
}

function TransitionDashboard({ plan, result }: { plan: CareerPlan; result: ReturnType<typeof careerProjection> }) {
  const shown = result.first ?? result.closest;
  const outflows = result.upcoming.map(month => ({ ...month, total: Math.round((month.expenses + month.amount) * 100) / 100 }));
  const outflowsTotal = outflows.reduce((sum, month) => sum + month.total, 0);
  const outflowsHighest = Math.max(1, ...outflows.map(month => month.total));
  const { thisMonth } = result;
  const metrics = [
    { label: "Guardado hoje", value: money(plan.savings), detail: "Valor informado para a saída" },
    { label: "Rescisão", value: money(plan.severance), detail: "Entra uma vez, no mês da saída" },
    { label: "Seguro-desemprego", value: result.insured ? money(plan.insuranceAmount * plan.insuranceInstallments) : money(0), detail: result.insured ? `${plan.insuranceInstallments} × ${money(plan.insuranceAmount)}` : "Não informado" },
    { label: "Sobra trabalhando este mês", value: money(thisMonth.surplus), detail: `Renda ${money(plan.currentIncome)} − custos fixos a pagar ${money(thisMonth.expenses)} − parcelas ${money(thisMonth.installments)}` },
  ];
  const highest = Math.max(...((shown?.timeline ?? []).map(month => month.balance)), 1);
  return <div className="space-y-4" aria-label="Resumo visual da transição">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(metric => <div key={metric.label} className="min-w-0 rounded-xl border border-border bg-background/60 p-4"><p className="text-xs text-muted-foreground">{metric.label}</p><p className="mt-2 break-words text-xl font-bold tabular-nums">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p></div>)}</div>
    {shown && <div className="rounded-xl border border-border p-4"><div><h3 className="font-semibold">{result.first ? `Os ${result.coveredMonths} meses depois da saída` : "A saída que chega mais perto"}</h3><p className="mt-1 text-xs text-muted-foreground">Saída em {careerPeriodLabel(shown.period)} · {result.insured ? "com o seguro" : "sem seguro"} · saldo no fim de cada mês</p></div>
      <div className="mt-4 space-y-2">{shown.timeline.map(month => <div key={month.period} className="grid grid-cols-[5.8rem_minmax(0,1fr)_auto] items-center gap-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)_auto]"><span className="capitalize text-muted-foreground">{careerPeriodLabel(month.period)}</span><div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(0, month.balance) / highest * 100}%` }} /></div><span className={month.balance < 0 ? "text-right font-medium tabular-nums text-expense" : "text-right font-medium tabular-nums"}>{money(month.balance)}</span></div>)}</div>
      <details className="mt-4 border-t border-border pt-3 text-sm"><summary className="cursor-pointer font-medium">Ver composição mês a mês</summary><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="text-muted-foreground"><tr><th className="pb-2 font-medium">Mês</th><th className="pb-2 font-medium">Rescisão</th><th className="pb-2 font-medium">Seguro</th><th className="pb-2 font-medium">Outra renda</th><th className="pb-2 font-medium">Custos fixos</th><th className="pb-2 font-medium">Parcelas</th><th className="pb-2 text-right font-medium">Saldo</th></tr></thead><tbody>{shown.timeline.map(month => <tr key={month.period} className="border-t border-border/60"><td className="py-2 capitalize">{careerPeriodLabel(month.period)}</td><td>{money(month.severance)}</td><td>{money(month.insurance)}</td><td>{money(month.income)}</td><td>{money(month.expenses)}</td><td>{money(month.installments)}</td><td className="text-right font-medium">{money(month.balance)}</td></tr>)}</tbody></table></div></details>
    </div>}
    <div className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><div><h3 className="font-semibold">Saídas dos próximos 12 meses</h3><p className="mt-1 text-xs text-muted-foreground">Tudo o que sai em cada mês: os custos fixos, que são os lançamentos manuais do Fluxo e se repetem todo mês, mais as parcelas de cartões e empréstimos de Cartões. O que já está pago neste mês não entra.</p></div><span className="text-sm tabular-nums">{money(outflowsTotal)} em 12 meses</span></div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded-full bg-primary/70" aria-hidden="true" />Custos fixos</span><span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded-full bg-expense/70" aria-hidden="true" />Cartões</span></div>
      <div className="mt-3 space-y-2.5">{outflows.map((month, index) => <div key={month.period} className="grid grid-cols-[5.8rem_minmax(0,1fr)_auto] items-center gap-x-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)_auto]"><span className="capitalize text-muted-foreground">{careerPeriodLabel(month.period)}{index === 0 && result.overdue > 0 ? " *" : ""}</span><div className="flex h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><div className="h-full bg-primary/70" style={{ width: `${month.expenses / outflowsHighest * 100}%` }} /><div className="h-full bg-expense/70" style={{ width: `${month.amount / outflowsHighest * 100}%` }} /></div><span className="text-right font-medium tabular-nums">{money(month.total)}</span><span className="col-start-2 col-end-4 text-[11px] text-muted-foreground tabular-nums">Custos fixos {money(month.expenses)} · Cartões {money(month.amount)}</span></div>)}</div>
      {result.overdue > 0 && <p className="mt-3 text-xs text-muted-foreground">* No mês atual entram {money(result.overdue)} de parcelas: as que vencem neste mês e as atrasadas. Se alguma já foi paga, marque como paga em Cartões.</p>}
    </div>
  </div>;
}

function FieldInput({ field, draft, setDraft }: { field: Field; draft: Draft; setDraft: React.Dispatch<React.SetStateAction<Draft>> }) {
  return <label className="block text-sm font-medium">{field.label}<Input className="mt-1" inputMode={field.integer ? "numeric" : "decimal"} value={draft[field.key]} onChange={e => setDraft(current => ({ ...current, [field.key]: e.target.value }))} /><span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">{field.help}</span></label>;
}

export function CareerTransitionPlan() {
  const store = useFinanceStore();
  const { user } = useAuth();
  const [draft, setDraft] = useState<Draft>(() => draftOf(store.careerPlan ?? DEFAULT_CAREER_PLAN));
  const [error, setError] = useState("");
  useEffect(() => { setDraft(draftOf(store.careerPlan ?? DEFAULT_CAREER_PLAN)); setError(""); }, [store.careerPlan, user?.id]);
  const plan = store.careerPlan;
  /* Cada lançamento manual de saída do Fluxo é um custo fixo de todo mês. */
  const flowFixed = fixedCostsFromFlow(store.cashflowMonths);
  const shownFields = flowFixed ? mainFields.filter(field => field.key !== "monthlyExpenses") : mainFields;
  const base = plan ? careerProjection(plan, store.banks, store.cashflowMonths) : null;
  /* Com seguro informado, mostra também quando daria para sair sem ele. */
  const withoutInsurance = plan && hasInsurance(plan) ? careerProjection(plan, store.banks, store.cashflowMonths, false) : null;
  const isDirty = JSON.stringify(draft) !== JSON.stringify(draftOf(plan ?? DEFAULT_CAREER_PLAN));
  const save = () => {
    const parsed = parseDraft(draft, plan ?? DEFAULT_CAREER_PLAN, !flowFixed);
    if (!parsed) { setError(flowFixed ? "Informe valores válidos." : "Informe valores válidos e custos fixos maiores que zero."); return; }
    setError(""); store.saveCareerPlan(parsed);
  };
  const fillFromFlow = () => {
    const total = (values: {amount: number}[]) => Math.round(values.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0) * 100) / 100;
    setDraft(d => ({ ...d, currentIncome: String(total(store.currentCashflow.incomes)).replace(".", ",") }));
  };
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-6 space-y-5" aria-labelledby="career-plan-title">
    <div className="flex flex-wrap justify-between gap-3"><div><h2 id="career-plan-title" className="flex items-center gap-2 text-xl font-bold"><BriefcaseBusiness className="h-5 w-5 text-primary" /> Planejar mudança de trabalho</h2><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Em que mês dá para sair do emprego e se manter, com a rescisão e o seguro-desemprego, sem o dinheiro ficar negativo. Os valores são estimativas, não uma garantia.</p></div></div>
    {plan && base && <div className="card-inset rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3" aria-live="polite">
      <p className="text-sm text-muted-foreground">{base.insured ? `Primeiro mês em que dá para sair e se manter até a última parcela do seguro (${base.coveredMonths} meses)` : `Primeiro mês em que dá para sair e se manter ${MIN_COVERED_MONTHS} meses sem renda`}</p>
      <p className="text-2xl font-bold capitalize">{base.unknown ? "Revise as parcelas em Cartões" : base.first ? careerPeriodLabel(base.first.period) : "Não encontrado nos próximos 36 meses"}</p>
      {base.first && <p className="text-sm">Saindo em {careerPeriodLabel(base.first.period)}, você começa com <strong>{money(base.first.starting)}</strong>{plan.severance > 0 ? ` (já com ${money(plan.severance)} de rescisão)` : ""}. O dinheiro não fica negativo em nenhum dos {base.coveredMonths} meses: o mais apertado é {careerPeriodLabel(base.first.lowestPeriod)}, com <strong>{money(base.first.lowest)}</strong>. No fim de {careerPeriodLabel(base.first.timeline[base.first.timeline.length - 1].period)} sobram <strong>{money(base.first.ending)}</strong>.</p>}
      {base.first && <p className="text-xs text-muted-foreground">Depois disso, as saídas e as parcelas precisam de uma nova renda.</p>}
      <p className="text-xs text-muted-foreground">Entram todas as saídas: {money(base.monthlyFixed)} de custos fixos em todos os meses{base.fixedCosts ? " (os lançamentos manuais do Fluxo)" : ""}, mais as parcelas de Cartões no mês de cada uma.</p>
      {base.unknown > 0 && <p className="text-sm text-destructive">Há {base.unknown} parcela(s) com valor ou vencimento inválido. Revise em Cartões para calcular.</p>}
      {!base.first && !base.unknown && base.closest && <p className="text-sm">Por quê: mesmo na saída que chega mais perto, em <strong>{careerPeriodLabel(base.closest.period)}</strong>, o dinheiro fica em <strong>{money(base.closest.lowest)}</strong> em {careerPeriodLabel(base.closest.lowestPeriod)}. Faltariam <strong>{money(base.closest.shortfall)}</strong> para não ficar negativo.</p>}
      {base.employedShortfall && <p className="text-sm text-destructive">Antes de sair, ainda trabalhando, o dinheiro fica negativo: {money(base.employedShortfall.balance)} em {careerPeriodLabel(base.employedShortfall.period)}. A renda atual não cobre os custos fixos mais as parcelas de Cartões, e esse buraco precisa ser coberto antes da saída.</p>}
      {withoutInsurance && <div className="border-t border-border pt-3"><p className="text-sm font-semibold">Sem o seguro: <span className="capitalize">{withoutInsurance.unknown ? "revise as parcelas sem data" : withoutInsurance.first ? careerPeriodLabel(withoutInsurance.first.period) : "nenhum mês em 36 meses"}</span></p><p className="mt-1 text-xs text-muted-foreground">Para o caso de o seguro não ser concedido: {MIN_COVERED_MONTHS} meses só com o guardado e a rescisão.</p></div>}
      {isDirty && <p className="text-xs text-primary">Há alterações não salvas. Salve para atualizar a projeção.</p>}
    </div>}
    {plan && base && <TransitionDashboard plan={plan} result={base} />}
    {!plan && <p className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm">Preencha os valores abaixo e toque em <strong>Salvar e calcular</strong> para ver o primeiro mês em que dá para sair e se manter com o seguro-desemprego sem ficar no negativo.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Informações para a projeção</h3><Button type="button" variant="outline" size="sm" onClick={fillFromFlow} disabled={!store.cloudReady}>Usar renda de {store.currentCashflow.month}</Button></div>
    <p className="text-xs text-muted-foreground">O botão traz a renda do mês no Fluxo. Nada é salvo até você confirmar.</p>
    {flowFixed && <div className="rounded-xl border border-border bg-background/60 p-4 text-sm"><div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-medium">Custos fixos do mês</p><p className="text-lg font-bold tabular-nums">{money(flowFixed.total)}</p></div><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Cada lançamento manual de saída do Fluxo é um custo fixo e entra em todos os meses, antes e depois da saída. Soma de {careerPeriodLabel(flowFixed.period)}. Para mudar, edite os lançamentos no Fluxo. Cartões entram à parte, pelas parcelas.</p><ul className="mt-3 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">{flowFixed.items.map((item, index) => <li key={index} className="flex justify-between gap-3"><span className="truncate text-muted-foreground">{item.label}{item.paid ? " · pago" : ""}</span><span className="tabular-nums">{money(item.amount)}</span></li>)}</ul></div>}
    <div className="grid gap-4 md:grid-cols-2">{shownFields.map(field => <FieldInput key={field.key} field={field} draft={draft} setDraft={setDraft} />)}</div>
    <p className="text-xs leading-relaxed text-muted-foreground">Em regra, o seguro-desemprego exige dispensa sem justa causa; pedido de demissão não dá direito a ele. <a href="https://www.gov.br/pt-br/servicos/solicitar-o-seguro-desemprego" target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">Consultar as regras no gov.br</a></p>
    <details className="rounded-xl border border-border p-4 text-sm leading-relaxed">
      <summary className="cursor-pointer font-semibold">Renda de uma nova atividade (opcional)</summary>
      <p className="mt-2 text-muted-foreground">Se você já tiver outra renda prevista depois da saída. Ela não se soma ao seguro: entra só nos meses sem parcela do benefício.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">{optionalFields.map(field => <FieldInput key={field.key} field={field} draft={draft} setDraft={setDraft} />)}</div>
    </details>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button onClick={save} disabled={!store.cloudReady || store.syncStatus === "conflict" || store.localRecoveryAvailable} className="gap-2">Salvar e calcular <ArrowRight className="h-4 w-4" /></Button>
    <details className="rounded-xl bg-secondary/40 p-4 text-sm"><summary className="cursor-pointer font-semibold">Como calculamos</summary><div className="mt-2 space-y-2"><p className="text-muted-foreground">O mês atual conta como mês de trabalho: entra a renda atual e saem os custos fixos ainda não pagos e as parcelas que vencem nele, com as atrasadas. Cada mês seguinte é testado como mês de saída, já sem a renda do emprego.</p><p className="text-muted-foreground">No mês da saída entra a rescisão; depois, as parcelas do seguro nos meses informados. Todo mês saem os custos fixos e as parcelas de cartões e empréstimos cadastradas em Cartões. Custo fixo é cada lançamento manual de saída do Fluxo: a soma do mês atual se repete em todos os meses. Tudo o que está em Cartões entra como parcela, no mês de cada uma. A saída serve quando o dinheiro não fica negativo em nenhum mês até a última parcela do seguro, ou por {MIN_COVERED_MONTHS} meses sem seguro. Zerar é aceito.</p><p className="text-muted-foreground">Se o dinheiro ficar negativo antes da saída, aparece um aviso, mas os meses seguintes continuam sendo testados. A simulação não calcula rescisão, FGTS nem juros futuros, e não soma valores guardados em outras metas.</p></div></details>
  </section>;
}
