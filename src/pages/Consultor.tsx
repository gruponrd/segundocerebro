import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Lightbulb, Pencil, Plus, RefreshCw } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { PageHeader } from "@/components/PageHeader";
import { LendingCheck } from "@/components/LendingCheck";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money } from "@/lib/planningTools";
import { saoPauloPeriod } from "@/lib/debtActionPlan";
import { setAdvisorMode, useAdvisorMode } from "@/lib/advisorMode";
import { buildAdvisorPlan, EXPENSIVE_RATE, VERY_EXPENSIVE_RATE, periodLabel, RESERVE_FULL_MONTHS, RESERVE_MIN_MONTHS, type AdvisorAllocation, type AdvisorStep, type GoalOutlook, type GoalPriority } from "@/lib/advisor";
import { dayNumber, pickLesson } from "@/lib/advisorWisdom";
import type { Goal } from "@/data/financialData";
import { cn } from "@/lib/utils";
import "@/styles/pages/advisor.css";

const STEP_LABEL: Record<AdvisorStep, string> = {
  "decimo": "Décimo",
  "credores": "Credores",
  "guardar-mais": "Guardar mais",
  "atrasada": "Vencida",
  "juros-altos": "Juros altos",
  "reserva-minima": "Reserva",
  "prazo": "Prazo",
  "divida-cara": "Dívida cara",
  "prazo-baixa": "Prazo",
  "reserva-completa": "Reserva",
  "objetivo": "Objetivo",
  "divida-barata": "Dívida",
};

const PRIORITY_LABEL: Record<GoalPriority, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

const STATUS: Record<GoalOutlook["status"], { label: (outlook: GoalOutlook) => string; tone: "good" | "warn" | "muted" }> = {
  "concluido": { label: () => "Concluído", tone: "good" },
  "no-prazo": { label: () => "No prazo", tone: "good" },
  "atrasado": { label: outlook => `Atrasa ${outlook.delayMonths} ${outlook.delayMonths === 1 ? "mês" : "meses"}`, tone: "warn" },
  "sem-prazo": { label: () => "Sem prazo", tone: "muted" },
  "longe": { label: () => "Mais de 10 anos", tone: "warn" },
};

const toMonthInput = (period?: number) => period === undefined ? "" : `${Math.floor(period / 12)}-${String(period % 12 + 1).padStart(2, "0")}`;
const fromMonthInput = (value: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 12 + Number(match[2]) - 1 : undefined;
};

interface NeedDraft { id: string | null; title: string; emoji: string; target: string; deadline: string; priority: GoalPriority }
const emptyDraft: NeedDraft = { id: null, title: "", emoji: "🎯", target: "", deadline: "", priority: "media" };

export default function ConsultorPage() {
  const store = useFinanceStore();
  const [lessonShift, setLessonShift] = useState(0);
  const [draft, setDraft] = useState<NeedDraft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [registered, setRegistered] = useState<{ key: string; name: string; amount: number; note: string }[]>([]);
  const mode = useAdvisorMode();

  const plan = useMemo(() => buildAdvisorPlan({ months: store.cashflowMonths, banks: store.banks, creditors: store.creditors, goals: store.goals, monthIndex: store.selectedMonth, mode }),
    [store.cashflowMonths, store.banks, store.creditors, store.goals, store.selectedMonth, mode]);
  const month = store.cashflowMonths[store.selectedMonth];
  const selectMonth = (index: number) => store.setSelectedMonth(Math.max(0, Math.min(store.cashflowMonths.length - 1, index)));

  if (!plan || !month) return <div className="page-container"><PageHeader title="Consultor" description="O que fazer com a sobra do mês, pensando no que vem pela frente." /><p className="sc-note">Não há mês selecionado no Fluxo.</p></div>;

  const isCurrentMonth = plan.period === saoPauloPeriod();
  const lesson = pickLesson(plan.tags, dayNumber(), lessonShift);
  const hourly = store.salary > 0 && store.monthlyHours > 0 ? store.salary / store.monthlyHours : 0;
  const open = plan.outlooks.filter(item => item.status !== "concluido");
  const done = plan.outlooks.filter(item => item.status === "concluido");
  const debtsPaid = plan.allocations.filter(item => item.kind === "creditor").reduce((sum, item) => sum + item.amount, 0);
  const saved = plan.allocations.filter(item => item.kind !== "creditor").reduce((sum, item) => sum + item.amount, 0) + plan.alreadySetAside;
  const tenth = Math.round(plan.income * 10) / 100;
  const reachedTenth = Math.round(saved * 100) >= Math.round(tenth * 100);
  const dabasir = plan.mode === "dabasir";
  const paidCreditors = plan.allocations.filter(item => item.kind === "creditor").length;
  const savedMore = plan.allocations.filter(item => item.step === "guardar-mais").reduce((sum, item) => sum + item.amount, 0);

  const register = (item: AdvisorAllocation) => {
    if (item.kind === "goal") store.depositToGoal(item.targetId, item.amount);
    if (item.kind === "new-reserve") store.addGoal("Reserva de emergência", Math.max(plan.reserve.full, item.amount), { priority: "alta", image: "🛟" });
    setRegistered(previous => [...previous, { key: `${item.kind}-${item.targetId}-${item.step}`, name: item.kind === "new-reserve" ? "Reserva de emergência" : item.name, amount: item.kind === "new-reserve" ? Math.max(plan.reserve.full, item.amount) : item.amount, note: item.kind === "new-reserve" ? "Objetivo criado com essa meta. Agora registre o que guardar nele." : "Registrado. A sobra livre já desconta este valor." }]);
  };

  const openDraft = (goal?: Goal) => {
    setDraftError("");
    setDraft(goal ? { id: goal.id, title: goal.title, emoji: goal.image || "🎯", target: String(goal.targetAmount), deadline: toMonthInput(goal.deadline), priority: goal.priority ?? "media" } : { ...emptyDraft });
  };
  const saveDraft = () => {
    if (!draft) return;
    const target = Number(draft.target.replace(",", "."));
    if (!draft.title.trim()) return setDraftError("Dê um nome para a necessidade.");
    if (!Number.isFinite(target) || target <= 0) return setDraftError("Informe um valor maior que zero.");
    const deadline = fromMonthInput(draft.deadline);
    if (draft.deadline && deadline === undefined) return setDraftError("Escolha um mês válido para o prazo.");
    const updates = { title: draft.title.trim(), targetAmount: Math.round(target * 100) / 100, image: draft.emoji || "🎯", deadline, priority: draft.priority };
    if (draft.id) store.updateGoal(draft.id, updates);
    else store.addGoal(updates.title, updates.targetAmount, { deadline, priority: draft.priority, image: updates.image });
    setDraft(null);
  };

  const monthName = periodLabel(plan.period);

  return (
    <div className="page-container cs-page">
      <PageHeader title="Consultor" description="O que fazer com a sobra do mês, pensando no que vem pela frente." actions={
        <div className="cs-head-controls">
        <div className="cs-modes" role="group" aria-label="Modo do consultor">
          <button type="button" aria-pressed={!dabasir} onClick={() => setAdvisorMode("padrao")}>Padrão</button>
          <button type="button" aria-pressed={dabasir} onClick={() => setAdvisorMode("dabasir")}>Dabasir</button>
        </div>
        <div className="cs-period" role="group" aria-label="Mês analisado">
          <button type="button" aria-label="Mês anterior" disabled={store.selectedMonth <= 0} onClick={() => selectMonth(store.selectedMonth - 1)}><ChevronLeft size={16} aria-hidden /></button>
          <span>{month.month} {month.year}</span>
          <button type="button" aria-label="Próximo mês" disabled={store.selectedMonth >= store.cashflowMonths.length - 1} onClick={() => selectMonth(store.selectedMonth + 1)}><ChevronRight size={16} aria-hidden /></button>
        </div>
        </div>
      } />

      <div className="cs-grid">
        <div className="cs-main">
          {/* Sobra livre do mês */}
          <section className="sc-panel cs-hero" aria-labelledby="cs-free-title">
            <p className="sc-label">Sobra livre de {monthName}</p>
            <p id="cs-free-title" className={cn("cs-free", plan.free <= 0 && "is-empty")}>{money(plan.free)}</p>
            <dl className="cs-math">
              <div><dt>Sobra prevista</dt><dd className={plan.surplus < 0 ? "text-expense" : undefined}>{money(plan.surplus)}</dd></div>
              {plan.alreadySetAside > 0 && <div><dt>Já guardado no mês</dt><dd>− {money(plan.alreadySetAside)}</dd></div>}
            </dl>
            <p className="sc-note">Sobra prevista é a renda do mês menos as saídas e parcelas, como no Início. Não é o saldo do banco.</p>
          </section>

          {/* Recomendação */}
          <section className="sc-panel" aria-labelledby="cs-plan-title">
            <div className="sc-panel-head"><div><h2 id="cs-plan-title">O que fazer com a sobra</h2><p>{dabasir ? "O décimo, os dois décimos dos credores e o que sobrar guardado, como Dabasir fazia. Cada item diz o porquê." : "Em ordem de prioridade. Cada item diz o porquê."}</p></div></div>
            <div className="cs-mode">
              <p className="sc-note">{dabasir
                ? `Como nas placas de argila de Dabasir: 10% da renda (${money(tenth)}) guardados antes de tudo, até 20% (${money(Math.round(plan.income * 20) / 100)}) para os credores, divididos na proporção de cada dívida, e o que passar disso também é guardado.`
                : "Põe cada real onde ele rende mais: juros altos primeiro, depois reserva e prazos."}</p>
            </div>
            {!plan.hasData ? <p className="cs-empty">Lance a renda e as contas de {month.month.toLocaleLowerCase("pt-BR")} no <Link to="/lancamentos" className="sc-text-link">Fluxo</Link> para receber a recomendação.</p>
              : plan.free <= 0 && !registered.length ? <p className="cs-empty">{plan.surplus <= 0 ? "Este mês não sobra nada. O plano é proteger o caixa e não assumir novas compras." : "Tudo o que sobrou este mês já foi guardado. Bom trabalho."}</p>
              : <ol className="cs-steps">
                {registered.map(item => <li key={`feito-${item.key}`} className="cs-step is-done">
                  <span className="cs-chip is-livre">Feito</span>
                  <div className="cs-step-body">
                    <p className="cs-step-title"><strong>{item.name}</strong><span className="cs-amount">{money(item.amount)}</span></p>
                    <span className="cs-done"><Check size={14} aria-hidden /> {item.note}</span>
                  </div>
                </li>)}
                {plan.allocations.map((item, index) => {
                  /* No modo Dabasir a reserva nova pode aparecer duas vezes (décimo e guardar mais): cria-se uma só. */
                  const reserveAbove = item.kind === "new-reserve" && plan.allocations.slice(0, index).some(other => other.kind === "new-reserve");
                  const key = `${item.kind}-${item.targetId}-${item.step}`;
                  return <li key={key} className="cs-step">
                    <span className={cn("cs-chip", `is-${item.step}`)}>{STEP_LABEL[item.step]}</span>
                    <div className="cs-step-body">
                      <p className="cs-step-title"><strong>{item.name}</strong><span className="cs-amount">{money(item.amount)}</span></p>
                      <p className="cs-step-reason">{item.reason}</p>
                      <div className="cs-step-action">
                        {item.kind === "creditor" ? <Link to="/cartoes/dividas" className="sc-text-link">Registrar pagamento em Dívidas <ArrowUpRight size={14} aria-hidden /></Link>
                          : !isCurrentMonth ? <span className="cs-later">Só dá para registrar no mês atual.</span>
                          : reserveAbove ? <span className="cs-later">Crie a reserva acima; depois registre este valor nela.</span>
                          : item.kind === "new-reserve" ? <Button size="sm" variant="outline" onClick={() => register(item)}><Plus size={14} aria-hidden /> Criar reserva</Button>
                          : <Button size="sm" variant="outline" onClick={() => register(item)}>Registrar que guardei</Button>}
                      </div>
                    </div>
                  </li>;
                })}
                {plan.unallocated > 0 && <li className="cs-step">
                  <span className="cs-chip is-livre">Livre</span>
                  <div className="cs-step-body">
                    <p className="cs-step-title"><strong>Sem destino</strong><span className="cs-amount">{money(plan.unallocated)}</span></p>
                    <p className="cs-step-reason">Dívidas, reserva e objetivos estão cobertos. Pode criar um novo objetivo ou gastar sem culpa.</p>
                  </div>
                </li>}
              </ol>}
          </section>

          {/* Ensinamento */}
          <section className="sc-panel cs-lesson" aria-labelledby="cs-lesson-title">
            <p className="cs-lesson-kicker"><BookOpen size={14} aria-hidden /> Ensinamento do dia</p>
            <h2 id="cs-lesson-title">{lesson.idea}</h2>
            <p>{lesson.text}</p>
            <p className="cs-lesson-action"><strong>Na prática:</strong> {lesson.action}</p>
            <div className="cs-lesson-foot">
              <span>{lesson.author ? <>Inspirado em <cite>{lesson.book}</cite>, de {lesson.author}</> : lesson.book}</span>
              <button type="button" onClick={() => setLessonShift(value => value + 1)}><RefreshCw size={13} aria-hidden /> Outro</button>
            </div>
          </section>

          {plan.alerts.length > 0 && <section className="sc-panel" aria-labelledby="cs-alerts-title">
            <div className="sc-panel-head"><div><h2 id="cs-alerts-title">Pontos de atenção</h2></div></div>
            <ul className="cs-alerts">
              {plan.alerts.map(alert => <li key={alert.id} className={`is-${alert.tone}`}>{alert.tone === "aviso" ? <AlertTriangle size={16} aria-hidden /> : <Lightbulb size={16} aria-hidden />}<span>{alert.text}</span></li>)}
            </ul>
          </section>}

          {/* Necessidades futuras */}
          <section className="sc-panel" aria-labelledby="cs-needs-title">
            <div className="sc-panel-head">
              <div><h2 id="cs-needs-title">Suas necessidades</h2><p>Objetivos com valor, prazo e prioridade. São os mesmos da aba Objetivos.</p></div>
              <Button size="sm" variant="outline" onClick={() => openDraft()}><Plus size={14} aria-hidden /> Nova</Button>
            </div>
            {!plan.outlooks.length && <p className="cs-empty">Cadastre o que vem pela frente, como mudança, CNH ou veículo, com valor e prazo.</p>}
            <ul className="cs-needs">
              {[...open, ...done].map(outlook => {
                const goal = outlook.goal;
                const pct = goal.targetAmount > 0 ? Math.min(100, goal.savedAmount / goal.targetAmount * 100) : 0;
                const status = STATUS[outlook.status];
                return <li key={goal.id} className="cs-need">
                  <div className="cs-need-head">
                    <span className="cs-need-mark" aria-hidden>{goal.image || "🎯"}</span>
                    <div className="cs-need-name"><strong>{goal.title}</strong><small>Prioridade {PRIORITY_LABEL[goal.priority ?? "media"].toLocaleLowerCase("pt-BR")}{outlook.deadline !== undefined ? ` · prazo ${periodLabel(outlook.deadline, "short")}` : ""}</small></div>
                    <span className={cn("cs-status", `is-${status.tone}`)}>{status.label(outlook)}</span>
                    <button type="button" className="cs-icon-button" aria-label={`Editar ${goal.title}`} onClick={() => openDraft(goal)}><Pencil size={14} aria-hidden /></button>
                  </div>
                  <div className="sc-progress" role="progressbar" aria-label={`Guardado em ${goal.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><span style={{ width: `${pct}%` }} /></div>
                  <dl className="cs-need-facts">
                    <div><dt>Guardado</dt><dd>{money(goal.savedAmount)} de {money(goal.targetAmount)}</dd></div>
                    {outlook.requiredMonthly !== undefined && <div><dt>Para o prazo</dt><dd>{money(outlook.requiredMonthly)}/mês</dd></div>}
                    {outlook.status !== "concluido" && <div><dt>Fica pronto</dt><dd>{outlook.finishPeriod !== null ? periodLabel(outlook.finishPeriod, "short") : "—"}</dd></div>}
                    {hourly > 0 && outlook.remaining > 0 && <div><dt>Em horas de trabalho</dt><dd>{Math.ceil(outlook.remaining / hourly).toLocaleString("pt-BR")} h</dd></div>}
                  </dl>
                </li>;
              })}
            </ul>
            {plan.debts.length > 0 && <>
              <h3 className="cs-subhead">Dívidas no plano</h3>
              <ul className="cs-debts">
                {plan.debts.map(debt => <li key={debt.creditor.id}>
                  <span className="cs-need-name"><strong>{debt.creditor.name}</strong><small>{money(debt.remaining)} em aberto · {debt.rate === null ? "taxa não informada" : `${debt.rate.toLocaleString("pt-BR")}% ao mês`}</small></span>
                  <span className="cs-debt-end"><small>Quitada</small>{debt.finishPeriod !== null ? periodLabel(debt.finishPeriod, "short") : "—"}</span>
                </li>)}
              </ul>
              <p className="sc-note">Considera só os valores extras do consultor. As parcelas que você já paga todo mês continuam no Fluxo.</p>
            </>}
          </section>

          {/* Antes de emprestar */}
          <LendingCheck income={plan.income} reserveSaved={plan.reserve.saved} reserveMinimum={plan.reserve.minimum} monthlyCost={plan.reserve.monthlyCost}
            openDebt={plan.debts.reduce((sum, debt) => sum + debt.remaining, 0)} hourly={hourly} />
        </div>

        <aside className="cs-side">
          {/* Divisão de Dabasir */}
          {plan.income > 0 && <section className="sc-panel" aria-labelledby="cs-rule-title">
            <div className="sc-panel-head"><div><h2 id="cs-rule-title">A divisão de Dabasir</h2><p>A regra de <cite>O Homem Mais Rico da Babilônia</cite> aplicada à renda de {month.month.toLocaleLowerCase("pt-BR")}: {money(plan.income)}.</p></div></div>
            <table className="cs-rule">
              <thead><tr><th scope="col">Parte</th><th scope="col">Regra</th><th scope="col">Neste plano</th></tr></thead>
              <tbody>
                <tr><th scope="row"><span className="cs-rule-pct">10%</span> Guardar</th><td>{money(plan.income * 0.1)}</td><td className={reachedTenth ? "is-ok" : "is-low"}>{money(saved)}</td></tr>
                <tr><th scope="row"><span className="cs-rule-pct">20%</span> Credores</th><td>{money(plan.income * 0.2)}</td><td>{debtsPaid > 0 ? `+ ${money(debtsPaid)}` : money(0)}</td></tr>
                <tr><th scope="row"><span className="cs-rule-pct">70%</span> Viver</th><td>{money(plan.income * 0.7)}</td><td>{money(Math.max(0, plan.income - plan.surplus))}</td></tr>
              </tbody>
            </table>
            <p className="cs-rule-note">{dabasir
              ? reachedTenth
                ? `Modo Dabasir ligado: o décimo é guardado primeiro${debtsPaid > 0 ? `, os credores recebem ${money(debtsPaid)}${paidCreditors > 1 ? " na proporção de cada dívida" : ""}` : ""}${savedMore > 0 ? ` e ${money(savedMore)} além do décimo também ficam guardados, como ensina Arkad` : ""}.`
                : "Modo Dabasir ligado, mas a sobra deste mês não chega ao décimo: tudo o que sobra vai para guardar."
              : reachedTenth
                ? `Você está guardando ${Math.round((plan.savingsRate ?? 0) * 100)}% da renda, acima do décimo de Dabasir.`
                : debtsPaid > 0
                  ? "Neste mês o plano padrão manda a sobra para dívidas caras, então não sobra para guardar. Para seguir Dabasir à risca, ligue o Modo Dabasir em “O que fazer com a sobra”."
                  : `Ainda abaixo do décimo de Dabasir: ${money(tenth)} por mês.`}</p>
            <p className="sc-note">"Credores" mostra só o valor extra do consultor; as parcelas e os juros que você já lança no Fluxo estão em "Viver", junto com as outras saídas do mês.</p>
          </section>}

          {/* Reserva */}
          {plan.reserve.monthlyCost > 0 && <section className="sc-panel" aria-labelledby="cs-reserve-title">
            <div className="sc-panel-head"><div><h2 id="cs-reserve-title">Reserva de emergência</h2><p>Seus gastos médios: {money(plan.reserve.monthlyCost)} por mês.</p></div></div>
            <p className="cs-reserve-figure">{(plan.reserve.monthsCovered ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} <small>de {RESERVE_FULL_MONTHS} meses cobertos</small></p>
            <div className="sc-progress" role="progressbar" aria-label="Meses de gastos cobertos pela reserva" aria-valuemin={0} aria-valuemax={RESERVE_FULL_MONTHS} aria-valuenow={Math.min(RESERVE_FULL_MONTHS, plan.reserve.monthsCovered ?? 0)}><span style={{ width: `${Math.min(100, (plan.reserve.monthsCovered ?? 0) / RESERVE_FULL_MONTHS * 100)}%` }} /></div>
            <p className="sc-note">{money(plan.reserve.saved)} guardados. Meta mínima: {money(plan.reserve.minimum)}; completa: {money(plan.reserve.full)}.{plan.reserve.goalId ? "" : " Crie um objetivo com “Reserva” no nome para acompanhar."}</p>
          </section>}

          <details className="sc-panel cs-how">
            <summary>Como o consultor decide</summary>
            {dabasir ? <ol>
              <li>O décimo: 10% da renda do mês vão para guardar, antes de pagar qualquer pessoa. O que você já guardou no mês conta.</li>
              <li>Dentro do décimo: reserva de {RESERVE_MIN_MONTHS} mês de gastos, parcelas de prazo dos objetivos, reserva completa e os demais objetivos.</li>
              <li>Os dois décimos dos credores: até 20% da renda, divididos entre todas as dívidas na proporção do que cada uma tem a receber.</li>
              <li>O que passar disso também é guardado: a parte que é sua não pode ser menos que um décimo, mas pode ser mais.</li>
              <li>Com tudo guardado, o resto vai aos credores; sem dívidas, segue a ordem padrão.</li>
              <li>Os sete décimos para viver são as saídas do Fluxo. Se passarem de 70% da renda, aparece um aviso.</li>
            </ol> : <ol>
              <li>Dívidas vencidas, para parar multa e juros de atraso.</li>
              <li>Dívidas com juros muito altos ({VERY_EXPENSIVE_RATE}% ao mês ou mais), como cheque especial e rotativo.</li>
              <li>Reserva mínima: {RESERVE_MIN_MONTHS} mês de gastos.</li>
              <li>A parcela que mantém o prazo dos objetivos de prioridade alta e média.</li>
              <li>Dívidas caras ({EXPENSIVE_RATE}% ao mês ou mais, ou sem taxa informada), da maior taxa para a menor.</li>
              <li>A parcela de prazo dos objetivos de prioridade baixa.</li>
              <li>Reserva completa: {RESERVE_FULL_MONTHS} meses de gastos.</li>
              <li>O resto adianta os objetivos, por prioridade e prazo.</li>
              <li>Dívidas baratas (abaixo de {EXPENSIVE_RATE}% ao mês).</li>
            </ol>}
            <p className="sc-note">Para os meses seguintes, o consultor usa o que estiver lançado no Fluxo; sem renda lançada, usa a média livre dos três últimos meses ({money(plan.baselineFree)}). Ele diz quanto separar e para quê, não onde investir. Os ensinamentos resumem, com palavras próprias, ideias dos livros citados.</p>
          </details>
        </aside>
      </div>

      <Dialog open={!!draft} onOpenChange={value => !value && setDraft(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{draft?.id ? "Editar necessidade" : "Nova necessidade"}</DialogTitle></DialogHeader>
          {draft && <form className="cs-form" onSubmit={event => { event.preventDefault(); saveDraft(); }}>
            <div className="cs-form-row">
              <label className="sc-field cs-emoji">Ícone<Input value={draft.emoji} maxLength={8} onChange={event => setDraft({ ...draft, emoji: event.target.value })} /></label>
              <label className="sc-field">Nome<Input value={draft.title} placeholder="Ex.: Mudança" autoFocus onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
            </div>
            <label className="sc-field">Valor total (R$)<Input inputMode="decimal" value={draft.target} placeholder="Ex.: 6000" onChange={event => setDraft({ ...draft, target: event.target.value })} /></label>
            <label className="sc-field">Prazo (opcional)<Input type="month" value={draft.deadline} onChange={event => setDraft({ ...draft, deadline: event.target.value })} /></label>
            <fieldset className="sc-field">
              <legend>Prioridade</legend>
              <div className="cs-segment">
                {(["alta", "media", "baixa"] as GoalPriority[]).map(value => <button key={value} type="button" aria-pressed={draft.priority === value} onClick={() => setDraft({ ...draft, priority: value })}>{PRIORITY_LABEL[value]}</button>)}
              </div>
            </fieldset>
            {draftError && <p role="alert" className="text-sm text-destructive">{draftError}</p>}
            <Button type="submit" className="w-full">{draft.id ? "Salvar" : "Adicionar"}</Button>
          </form>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
