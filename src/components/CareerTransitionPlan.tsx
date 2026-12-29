import { useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinanceStore } from "@/stores/financeStore";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_CAREER_PLAN, MIN_COVERED_MONTHS, careerPeriodLabel, careerProjection, fixedCostGroups, hasInsurance, type CareerCandidate, type CareerPlan } from "@/lib/careerTransition";
import { money } from "@/lib/planningTools";

type FieldKey = "savings" | "severance" | "currentIncome" | "monthlyExpenses" | "insuranceAmount" | "insuranceInstallments" | "insuranceDelay" | "extraIncome";
type Draft = Record<FieldKey, string>;
type Field = { key: FieldKey; label: string; help: string; max?: number; integer?: boolean };
const fields: Field[] = [
  { key: "savings", label: "Quanto tenho guardado hoje", help: "Dinheiro já guardado, sem o salário deste mês que ainda vai entrar: o mês atual já entra no cálculo como mês de trabalho." },
  { key: "severance", label: "Rescisão líquida estimada", help: "Fica inteira como sua margem. O cálculo não usa esse dinheiro para pagar os custos." },
  { key: "currentIncome", label: "Renda líquida mensal enquanto trabalho", help: "O que entra por mês enquanto continuar no emprego. Deixa de entrar no mês da saída." },
  { key: "monthlyExpenses", label: "Custos fixos do mês", help: "Ainda não há saídas lançadas no Fluxo. Informe aqui luz, água, internet, aluguel e o que mais se paga todo mês fora dos cartões. Quando houver Saídas diretas em Lançamentos, elas passam a ser usadas." },
  { key: "insuranceAmount", label: "Parcela do seguro-desemprego", help: "Valor estimado de cada parcela. Use zero para calcular sem o seguro." },
  { key: "insuranceInstallments", label: "Número de parcelas do seguro", help: "De 3 a 5, conforme o tempo de trabalho. Confirme no gov.br.", max: 5, integer: true },
  { key: "insuranceDelay", label: "Meses até a primeira parcela", help: "Zero se cair no mês da saída; 1 se cair no mês seguinte, o mais comum.", max: 12, integer: true },
  { key: "extraIncome", label: "Extra por mês depois da saída (opcional)", help: "Algum dinheiro a mais para ajudar nos custos, somado ao seguro a partir do mês da saída. Use zero se não houver." },
];
const draftOf = (p: CareerPlan): Draft => Object.fromEntries(fields.map(({ key }) => [key, String(p[key] ?? 0).replace(".", ",")])) as Draft;

function parseDraft(draft: Draft, previous: CareerPlan, needsFixed: boolean): CareerPlan | null {
  /* "Meses de reserva" e "nova atividade" não entram mais no cálculo; os valores guardados ficam como estavam. */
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
  /* Mês de saída escolhido para ver a conta; sem escolha, o primeiro que dá certo. */
  const [chosen, setChosen] = useState<number | null>(null);
  const fallback: CareerCandidate | null = result.first ?? result.closest;
  const shown = result.options.find(option => option.period === chosen) ?? fallback;
  const outflows = result.upcoming.map(month => ({ ...month, total: Math.round((month.expenses + month.amount) * 100) / 100 }));
  const outflowsTotal = outflows.reduce((sum, month) => sum + month.total, 0);
  const outflowsHighest = Math.max(1, ...outflows.map(month => month.total));
  const { thisMonth } = result;
  const metrics = [
    { label: "Guardado hoje", value: money(plan.savings), detail: "Cobre o que o seguro não pagar" },
    { label: "Rescisão", value: money(plan.severance), detail: "Sua margem: não é usada nos custos" },
    { label: "Seguro-desemprego", value: result.insured ? money(plan.insuranceAmount * plan.insuranceInstallments) : money(0), detail: result.insured ? `${plan.insuranceInstallments} × ${money(plan.insuranceAmount)}` : "Não informado" },
    { label: "Sobra trabalhando este mês", value: money(thisMonth.surplus), detail: `Renda ${money(plan.currentIncome)} − custos fixos a pagar ${money(thisMonth.expenses)} − Cartões ${money(thisMonth.installments)}` },
  ];
  const highest = Math.max(...((shown?.timeline ?? []).map(month => month.balance)), 1);
  return <div className="space-y-4" aria-label="Resumo visual da transição">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(metric => <div key={metric.label} className="min-w-0 rounded-xl border border-border bg-background/60 p-4"><p className="text-xs text-muted-foreground">{metric.label}</p><p className="mt-2 break-words text-xl font-bold tabular-nums">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p></div>)}</div>
    {result.options.length > 0 && <div className="rounded-xl border border-border p-4"><h3 className="font-semibold">Se você sair em…</h3><p className="mt-1 text-xs text-muted-foreground">Toque em um mês para ver a conta a partir dele. O extra é quanto faltaria entrar por mês{plan.extraIncome ? ", além do que você informou," : ""} para pagar os custos sem usar a rescisão.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{result.options.map(option => {
        const fits = option.extraNeeded === 0;
        return <button key={option.period} type="button" aria-pressed={option.period === shown?.period} onClick={() => setChosen(option.period)} className={`min-w-0 rounded-lg border p-3 text-left transition-colors ${option.period === shown?.period ? "border-primary bg-primary/10" : "border-border hover:bg-secondary/60"}`}><span className="block text-sm font-medium first-letter:uppercase">{careerPeriodLabel(option.period)}</span><span className={`mt-1 block text-xs tabular-nums ${fits ? "text-income" : "text-muted-foreground"}`}>{fits ? "Dá para sair" : `Falta ${money(option.extraNeeded)} por mês`}</span></button>;
      })}</div>
    </div>}
    {shown && <div className="rounded-xl border border-border p-4"><div><h3 className="font-semibold">Saindo em {careerPeriodLabel(shown.period)}</h3><p className="mt-1 text-xs text-muted-foreground">Começa com {money(shown.starting)} guardados, sem contar a rescisão. À direita, o que resta no fim de cada mês.</p></div>
      <div className="mt-4 space-y-2.5">{shown.timeline.map(month => <div key={month.period} className="grid grid-cols-[5.8rem_minmax(0,1fr)_auto] items-center gap-x-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)_auto]"><span className="text-muted-foreground first-letter:uppercase">{careerPeriodLabel(month.period)}</span><div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><div className="h-full rounded-full bg-primary/80" style={{ width: `${Math.max(0, month.balance) / highest * 100}%` }} /></div><span className={month.balance < 0 ? "text-right font-medium tabular-nums text-expense" : "text-right font-medium tabular-nums"}>{money(month.balance)}</span><span className="col-start-2 col-end-4 text-[11px] text-muted-foreground tabular-nums"><span className="whitespace-nowrap">Fixos {money(month.expenses)}</span> <span className="whitespace-nowrap">+ Cartões {money(month.installments)}</span> <span className="whitespace-nowrap">· Seguro {money(month.insurance)}</span>{month.extra > 0 && <> <span className="whitespace-nowrap">· Extra {money(month.extra)}</span></>}</span></div>)}</div>
      {shown.extraNeeded > 0 && <p className="mt-3 text-sm">Com mais <strong>{money(shown.extraNeeded)}</strong> de extra por mês, essa saída fecha sem usar a rescisão.</p>}
    </div>}
    <div className="rounded-xl border border-border p-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><div><h3 className="font-semibold">Custo de cada mês</h3><p className="mt-1 text-xs text-muted-foreground">Os custos fixos, que são as Saídas diretas daquele mês em Lançamentos, mais todos os lançamentos de Cartões dele. É o mesmo antes e depois da saída. O que já está pago neste mês não entra.</p></div><span className="text-sm tabular-nums">{money(outflowsTotal)} em 12 meses</span></div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded-full bg-primary/70" aria-hidden="true" />Custos fixos</span><span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded-full bg-expense/70" aria-hidden="true" />Cartões</span></div>
      <div className="mt-3 space-y-2.5">{outflows.map((month, index) => <div key={month.period} className="grid grid-cols-[5.8rem_minmax(0,1fr)_auto] items-center gap-x-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)_auto]"><span className="text-muted-foreground first-letter:uppercase">{careerPeriodLabel(month.period)}{index === 0 && result.overdue > 0 ? " *" : ""}</span><div className="flex h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true"><div className="h-full bg-primary/70" style={{ width: `${month.expenses / outflowsHighest * 100}%` }} /><div className="h-full bg-expense/70" style={{ width: `${month.amount / outflowsHighest * 100}%` }} /></div><span className="text-right font-medium tabular-nums">{money(month.total)}</span><span className="col-start-2 col-end-4 text-[11px] text-muted-foreground tabular-nums">Custos fixos {money(month.expenses)} · Cartões {money(month.amount)}</span></div>)}</div>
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
  /* Custo fixo de cada mês: as Saídas diretas dele no Fluxo. */
  const fixedGroups = fixedCostGroups(store.cashflowMonths);
  const hasFlowFixed = fixedGroups.length > 0;
  const shownFields = hasFlowFixed ? fields.filter(field => field.key !== "monthlyExpenses") : fields;
  const base = plan ? careerProjection(plan, store.banks, store.cashflowMonths) : null;
  /* Com seguro informado, mostra também quando daria para sair sem ele. */
  const withoutInsurance = plan && hasInsurance(plan) ? careerProjection(plan, store.banks, store.cashflowMonths, false) : null;
  /* Mês usado como exemplo do custo fixo: o da saída, ou o próximo. */
  const sampleMonth = base?.first?.timeline[0] ?? base?.upcoming[1];
  const isDirty = JSON.stringify(draft) !== JSON.stringify(draftOf(plan ?? DEFAULT_CAREER_PLAN));
  const save = () => {
    const parsed = parseDraft(draft, plan ?? DEFAULT_CAREER_PLAN, !hasFlowFixed);
    if (!parsed) { setError(hasFlowFixed ? "Informe valores válidos." : "Informe valores válidos e custos fixos maiores que zero."); return; }
    setError(""); store.saveCareerPlan(parsed);
  };
  const fillFromFlow = () => {
    const total = (values: {amount: number}[]) => Math.round(values.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0) * 100) / 100;
    setDraft(d => ({ ...d, currentIncome: String(total(store.currentCashflow.incomes)).replace(".", ",") }));
  };
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-6 space-y-5" aria-labelledby="career-plan-title">
    <div className="flex flex-wrap justify-between gap-3"><div><h2 id="career-plan-title" className="flex items-center gap-2 text-xl font-bold"><BriefcaseBusiness className="h-5 w-5 text-primary" /> Planejar mudança de trabalho</h2><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Em que mês dá para sair do emprego e pagar todos os custos com o seguro-desemprego, sem mexer na rescisão. Os valores são estimativas, não uma garantia.</p></div></div>
    {plan && base && <div className="card-inset rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3" aria-live="polite">
      <p className="text-sm text-muted-foreground">{base.insured ? "Primeiro mês em que dá para sair sem mexer na rescisão, até a última parcela do seguro" : `Primeiro mês em que dá para sair e se manter ${MIN_COVERED_MONTHS} meses sem seguro e sem mexer na rescisão`}</p>
      <p className="text-2xl font-bold first-letter:uppercase">{base.unknown ? "Revise as parcelas em Cartões" : base.first ? careerPeriodLabel(base.first.period) : "Não encontrado nos próximos 36 meses"}</p>
      {base.first && <p className="text-sm">Saindo em {careerPeriodLabel(base.first.period)}, você tem <strong>{money(base.first.starting)}</strong> guardados. {base.insured ? <>Com o seguro{plan.extraIncome ? " e o extra" : ""}, isso</> : <>Isso{plan.extraIncome ? ", com o extra," : ""}</>} paga todos os custos até {careerPeriodLabel(base.first.timeline[base.first.timeline.length - 1].period)}. O mês mais apertado é {careerPeriodLabel(base.first.lowestPeriod)}, com <strong>{money(base.first.lowest)}</strong> de sobra.</p>}
      {base.first && plan.severance > 0 && <p className="text-sm">Sua margem é a rescisão inteira, <strong>{money(plan.severance)}</strong>, mais os <strong>{money(base.first.ending)}</strong> que restam no fim de {careerPeriodLabel(base.first.timeline[base.first.timeline.length - 1].period)}. Depois disso, os custos precisam de uma nova renda.</p>}
      {base.options[0] && base.options[0].extraNeeded > 0 && <p className="text-sm">Para sair já em {careerPeriodLabel(base.options[0].period)}, faltariam <strong>{money(base.options[0].extraNeeded)}</strong> de extra por mês.</p>}
      <p className="text-xs text-muted-foreground">Custo de cada mês: {base.fixedFromFlow ? "as Saídas diretas daquele mês em Lançamentos" : "os custos fixos"}{sampleMonth ? ` (${money(sampleMonth.expenses)} em ${careerPeriodLabel(sampleMonth.period)})` : ""} mais todos os lançamentos de Cartões dele. Não muda com a saída.</p>
      {base.unknown > 0 && <p className="text-sm text-destructive">Há {base.unknown} parcela(s) com valor ou vencimento inválido. Revise em Cartões para calcular.</p>}
      {!base.first && !base.unknown && base.closest && <p className="text-sm">Por quê: mesmo na saída que chega mais perto, em <strong>{careerPeriodLabel(base.closest.period)}</strong>, o dinheiro fica em <strong>{money(base.closest.lowest)}</strong> em {careerPeriodLabel(base.closest.lowestPeriod)} sem usar a rescisão. Faltariam <strong>{money(base.closest.extraNeeded)}</strong> de extra por mês.</p>}
      {base.employedShortfall && <p className="text-sm text-destructive">Antes de sair, ainda trabalhando, o dinheiro fica negativo: {money(base.employedShortfall.balance)} em {careerPeriodLabel(base.employedShortfall.period)}. A renda atual não cobre os custos fixos mais Cartões, e esse buraco precisa ser coberto antes da saída.</p>}
      {withoutInsurance && <div className="border-t border-border pt-3"><p className="text-sm font-semibold">Sem o seguro: <span>{withoutInsurance.unknown ? "revise as parcelas sem data" : withoutInsurance.first ? careerPeriodLabel(withoutInsurance.first.period) : "nenhum mês em 36 meses"}</span></p><p className="mt-1 text-xs text-muted-foreground">Se o seguro não for concedido: {MIN_COVERED_MONTHS} meses só com o guardado{plan.extraIncome ? " e o extra" : ""}, ainda sem mexer na rescisão.</p></div>}
      {isDirty && <p className="text-xs text-primary">Há alterações não salvas. Salve para atualizar a projeção.</p>}
    </div>}
    {plan && base && <TransitionDashboard plan={plan} result={base} />}
    {!plan && <p className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm">Preencha os valores abaixo e toque em <strong>Salvar e calcular</strong> para ver o primeiro mês em que o seguro-desemprego paga os custos sem mexer na rescisão.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Informações para a projeção</h3><Button type="button" variant="outline" size="sm" onClick={fillFromFlow} disabled={!store.cloudReady}>Usar renda de {store.currentCashflow.month}</Button></div>
    <p className="text-xs text-muted-foreground">O botão traz a renda do mês no Fluxo. Nada é salvo até você confirmar.</p>
    {hasFlowFixed && <div className="rounded-xl border border-border bg-background/60 p-4 text-sm">
      <p className="font-medium">Custos fixos: suas Saídas diretas</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Cada mês usa o total de Saídas diretas dele, na página Lançamentos. Um gasto pontual conta só no mês em que está, e um mês ainda sem lançamentos repete o último que tem. Cartões entram à parte, pelas parcelas.</p>
      <ul className="mt-3 divide-y divide-border">{fixedGroups.map(({ from, to, costs }) => <li key={from} className="py-3 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="first-letter:uppercase">{careerPeriodLabel(from)}{to > from ? ` a ${careerPeriodLabel(to)}` : ""}</span><span className="font-bold tabular-nums">{money(costs.total)}{to > from ? " por mês" : ""}</span></div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground tabular-nums">{costs.items.map(item => `${item.label} ${money(item.amount)}`).join(" · ")}</p>
        {costs.open < costs.total && <p className="mt-1 text-xs text-muted-foreground tabular-nums">Já pago: {money(costs.total - costs.open)}. Entram na conta os {money(costs.open)} que faltam.</p>}
      </li>)}</ul>
    </div>}
    <div className="grid gap-4 md:grid-cols-2">{shownFields.map(field => <FieldInput key={field.key} field={field} draft={draft} setDraft={setDraft} />)}</div>
    <p className="text-xs leading-relaxed text-muted-foreground">Em regra, o seguro-desemprego exige dispensa sem justa causa; pedido de demissão não dá direito a ele. Trabalhar durante o benefício pode suspender ou cancelar as parcelas: confirme antes de contar com um extra. <a href="https://www.gov.br/pt-br/servicos/solicitar-o-seguro-desemprego" target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">Consultar as regras no gov.br</a></p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button onClick={save} disabled={!store.cloudReady || store.syncStatus === "conflict" || store.localRecoveryAvailable} className="gap-2">Salvar e calcular <ArrowRight className="h-4 w-4" /></Button>
    <details className="rounded-xl bg-secondary/40 p-4 text-sm"><summary className="cursor-pointer font-semibold">Como calculamos</summary><div className="mt-2 space-y-2"><p className="text-muted-foreground"><strong>Custo do mês</strong> = custos fixos + todos os lançamentos de Cartões daquele mês. Custo fixo é o total de Saídas diretas daquele mês em Lançamentos: um gasto pontual conta só no mês em que está. Um mês sem lançamentos repete o último que tem. A conta é a mesma antes e depois da saída. Compras que ainda não foram lançadas em Cartões não aparecem.</p><p className="text-muted-foreground"><strong>Até sair</strong>, o mês atual conta como mês de trabalho: entra a renda e saem os custos ainda não pagos, com as parcelas atrasadas. O que sobra em cada mês de trabalho se junta ao guardado.</p><p className="text-muted-foreground"><strong>A partir da saída</strong>, a renda do emprego para. Entram só as parcelas do seguro, nos meses informados, e o extra, se houver. A rescisão não paga custo nenhum. O mês serve quando o guardado não fica negativo até a última parcela do seguro, ou por {MIN_COVERED_MONTHS} meses sem seguro. Zerar é aceito.</p><p className="text-muted-foreground">Se o dinheiro ficar negativo antes da saída, aparece um aviso, mas os meses seguintes continuam sendo testados. A simulação não calcula rescisão, FGTS nem juros futuros, e não soma valores guardados em outras metas.</p></div></details>
  </section>;
}
