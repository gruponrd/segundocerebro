import type { Bank, CashflowMonth, Creditor, Goal } from "@/data/financialData";
import { cashflowPeriod } from "@/lib/cashflowMonths";
import { averageMonthOutflow, forecastSurplus, monthIncome } from "@/lib/financeCalculations";

/*
 * Consultor: divide a sobra livre do mês entre dívidas, reserva e objetivos, numa ordem fixa
 * e explicável. Tudo é calculado no aparelho, em centavos, sem serviço externo.
 *
 * A sobra livre é a sobra prevista do Fluxo menos o que já foi guardado no mês (sem margem de segurança).
 *
 * Ordem de cada mês:
 *  1. dívidas vencidas (só no mês atual, que é o único com data real), depois dívidas com juros muito altos (5% ao mês ou mais);
 *  2. reserva mínima: 1 mês de gastos;
 *  3. objetivos com prazo e prioridade alta ou média: a parcela que mantém o prazo;
 *  4. dívidas caras (1% ao mês ou mais, ou sem taxa informada), da maior taxa para a menor;
 *  5. objetivos com prazo e prioridade baixa: a parcela que mantém o prazo;
 *  6. reserva completa: 3 meses de gastos;
 *  7. o restante vai para os objetivos, por prioridade e prazo;
 *  8. dívidas baratas (abaixo de 1% ao mês).
 *
 * Modo Dabasir, fiel a O Homem Mais Rico da Babilônia (escolhido pela pessoa):
 *  1. o décimo: 10% da renda do mês vão para guardar antes de tudo (reserva, depois objetivos);
 *     o que já foi guardado no mês conta para o décimo;
 *  2. os dois décimos dos credores: até 20% da renda, divididos entre todas as dívidas na proporção
 *     do que cada uma tem a receber, como nas placas de argila de Dabasir;
 *  3. o que passar disso também é guardado: a parte que é sua não pode ser menos que um décimo,
 *     mas pode ser mais (Arkad);
 *  4. com tudo guardado, o resto vai aos credores e, sem dívidas, segue a ordem acima.
 * Os sete décimos para viver não são dinheiro a dividir: um aviso aparece quando as saídas passam deles.
 */

export type AdvisorStep = "decimo" | "credores" | "guardar-mais" | "atrasada" | "juros-altos" | "reserva-minima" | "prazo" | "divida-cara" | "prazo-baixa" | "reserva-completa" | "objetivo" | "divida-barata";
export type GoalPriority = NonNullable<Goal["priority"]>;
export type AdvisorMode = "padrao" | "dabasir";
/** Parte da renda que Dabasir guardava antes de pagar qualquer pessoa. */
export const DABASIR_TENTH = 0.1;
/** Parte da renda que Dabasir dava aos credores. */
export const DABASIR_CREDITORS = 0.2;
/** Parte da renda com que Dabasir vivia. */
export const DABASIR_LIVING = 0.7;

export const EXPENSIVE_RATE = 1;
/** A partir desta taxa, quitar vem antes até da reserva mínima: nenhuma aplicação segura rende isso. */
export const VERY_EXPENSIVE_RATE = 5;
export const RESERVE_MIN_MONTHS = 1;
export const RESERVE_FULL_MONTHS = 3;
const HORIZON = 120;
const NEW_RESERVE_ID = "__nova-reserva__";
const PRIORITY_RANK: Record<GoalPriority, number> = { alta: 0, media: 1, baixa: 2 };

export interface AdvisorAllocation {
  kind: "goal" | "creditor" | "new-reserve";
  targetId: string;
  name: string;
  amount: number;
  step: AdvisorStep;
  reason: string;
}

export type GoalOutlookStatus = "concluido" | "no-prazo" | "atrasado" | "sem-prazo" | "longe";

export interface GoalOutlook {
  goal: Goal;
  isReserve: boolean;
  remaining: number;
  deadline?: number;
  monthsLeft?: number;
  /** Quanto por mês mantém o prazo, contando a partir do mês analisado. */
  requiredMonthly?: number;
  /** Quanto a recomendação deste mês separa para o objetivo. */
  thisMonth: number;
  /** Quanto já foi guardado no mês analisado. */
  alreadyThisMonth: number;
  finishPeriod: number | null;
  status: GoalOutlookStatus;
  delayMonths: number;
}

export interface DebtOutlook {
  creditor: Creditor;
  remaining: number;
  rate: number | null;
  thisMonth: number;
  finishPeriod: number | null;
}

export interface AdvisorAlert {
  id: string;
  tone: "aviso" | "dica";
  text: string;
}

export interface AdvisorPlan {
  mode: AdvisorMode;
  period: number;
  hasData: boolean;
  income: number;
  surplus: number;
  alreadySetAside: number;
  free: number;
  allocations: AdvisorAllocation[];
  unallocated: number;
  outlooks: GoalOutlook[];
  debts: DebtOutlook[];
  alerts: AdvisorAlert[];
  reserve: { goalId: string | null; saved: number; minimum: number; full: number; monthsCovered: number | null; monthlyCost: number };
  /** Sobra livre estimada para os meses seguintes. */
  baselineFree: number;
  /** Parte da renda do mês que vai para guardar (reserva e objetivos), já separada ou recomendada. */
  savingsRate: number | null;
  tags: AdvisorTag[];
}

export type AdvisorTag = "aperto" | "divida" | "reserva" | "prazo" | "consumo" | "constancia" | "geral";

const cents = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : 0;
const reais = (value: number) => value / 100;

export function isReserveGoal(goal: Pick<Goal, "title">): boolean {
  return /reserva|emerg[eê]ncia|colch[aã]o/i.test(goal.title);
}

export function goalPriority(goal: Goal): GoalPriority {
  return goal.priority && goal.priority in PRIORITY_RANK ? goal.priority : "media";
}

function validDeadline(goal: Goal): number | undefined {
  return typeof goal.deadline === "number" && Number.isInteger(goal.deadline) && goal.deadline > 0 ? goal.deadline : undefined;
}

export function contributedIn(goal: Goal, period: number): number {
  return (goal.contributions ?? []).filter(item => item.period === period).reduce((sum, item) => sum + cents(item.amount), 0);
}

export function periodLabel(period: number, style: "long" | "short" = "long"): string {
  const text = new Intl.DateTimeFormat("pt-BR", { month: style === "long" ? "long" : "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1)));
  return text.replace(" de ", style === "short" ? "/" : " de ").replace(".", "");
}

function dateInSaoPaulo(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (name: string) => parts.find(part => part.type === name)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const moneyText = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface SimGoal { goal: Goal; saved: number; target: number; reserve: boolean; deadline?: number; priority: GoalPriority }
interface SimCreditor { creditor: Creditor; remaining: number; rate: number | null }
interface SimState { goals: SimGoal[]; creditors: SimCreditor[]; newReserve: number }

interface MonthContext {
  period: number;
  first: boolean;
  today: string;
  reserveMin: number;
  reserveFull: number;
  /** Já guardado no mês analisado, por objetivo. Só vale no primeiro mês. */
  contributed: Map<string, number>;
  mode: AdvisorMode;
  /** Modo Dabasir: quanto do décimo ainda falta guardar neste mês, em centavos. */
  tenth: number;
  /** Modo Dabasir: os dois décimos da renda para os credores, em centavos. */
  creditorsShare: number;
}

function allocateMonth(state: SimState, budget: number, ctx: MonthContext): AdvisorAllocation[] {
  let free = Math.max(0, budget);
  /* Teto do trecho em andamento: no modo Dabasir, o décimo. */
  let cap = Infinity;
  const result: AdvisorAllocation[] = [];
  const give = (kind: AdvisorAllocation["kind"], targetId: string, name: string, want: number, step: AdvisorStep, reason: string) => {
    const amount = Math.max(0, Math.min(free, cap, want));
    if (amount <= 0) return 0;
    free -= amount;
    cap -= amount;
    /* As partes de Dabasir ficam em linhas próprias, para a pessoa ver de onde vem cada valor. */
    const own = (value: AdvisorStep) => value === "decimo" || value === "guardar-mais";
    const existing = result.find(item => item.kind === kind && item.targetId === targetId && (own(item.step) || own(step) ? item.step === step : true));
    if (existing) existing.amount += amount; else result.push({ kind, targetId, name, amount, step, reason });
    return amount;
  };
  const reserveGoal = state.goals.find(item => item.reserve);
  const fillReserve = (cap: number, step: AdvisorStep, reason: string) => {
    if (cap <= 0) return;
    if (reserveGoal) {
      const limit = Math.min(cap, reserveGoal.target);
      reserveGoal.saved += give("goal", reserveGoal.goal.id, reserveGoal.goal.title, limit - reserveGoal.saved, step, reason);
    } else {
      state.newReserve += give("new-reserve", NEW_RESERVE_ID, "Reserva de emergência", cap - state.newReserve, step, reason);
    }
  };
  const datedGoals = (priorities: GoalPriority[]) => state.goals
    .filter(item => !item.reserve && item.deadline !== undefined && priorities.includes(item.priority) && item.saved < item.target)
    .sort((a, b) => a.deadline! - b.deadline! || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  const keepDeadline = (item: SimGoal, step: AdvisorStep) => {
    const done = ctx.first ? ctx.contributed.get(item.goal.id) ?? 0 : 0;
    const monthsLeft = item.deadline! - ctx.period + 1;
    const remainingAtStart = item.target - item.saved + done;
    const required = monthsLeft <= 0 ? remainingAtStart : Math.ceil(remainingAtStart / monthsLeft);
    const reason = monthsLeft <= 0
      ? "O prazo já passou: o que falta entra antes dos outros objetivos."
      : `Parcela que mantém o prazo de ${periodLabel(item.deadline!)}: faltam ${monthsLeft} ${monthsLeft === 1 ? "mês" : "meses"}.`;
    item.saved += give("goal", item.goal.id, item.goal.title, Math.min(required - done, item.target - item.saved), step, reason);
  };
  const payCreditors = (list: SimCreditor[], step: AdvisorStep) => {
    for (const item of list) {
      const reason = item.rate === null
        ? "Taxa não informada: trate como dívida cara até saber os juros."
        : `Juros de ${item.rate.toLocaleString("pt-BR")}% ao mês: cada R$ 100 abatidos deixam de custar ${moneyText(item.rate)} por mês.${step === "juros-altos" ? " Vem antes da reserva porque nenhuma aplicação segura rende isso." : ""}`;
      item.remaining -= give("creditor", item.creditor.id, item.creditor.name, item.remaining, step, reason);
    }
  };
  /* Dabasir: divide o dinheiro entre todos os credores, na proporção do que cada um tem a receber. */
  const payProportionally = (list: SimCreditor[]) => {
    const open = list.filter(item => item.remaining > 0);
    const total = open.reduce((sum, item) => sum + item.remaining, 0);
    if (!open.length || free <= 0) return;
    const pool = Math.min(free, cap, total);
    const shares = open.map(item => pool >= total ? item.remaining : Math.floor(pool * item.remaining / total));
    let left = pool - shares.reduce((sum, value) => sum + value, 0);
    /* Os centavos do arredondamento vão para as maiores dívidas; nenhuma parte passa do saldo. */
    for (const index of open.map((_, index) => index).sort((a, b) => open[b].remaining - open[a].remaining)) {
      if (left <= 0) break;
      if (shares[index] < open[index].remaining) { shares[index] += 1; left -= 1; }
    }
    open.forEach((item, index) => {
      const pct = Math.round(item.remaining / total * 100);
      const rate = item.rate === null ? " Taxa não informada." : ` Juros de ${item.rate.toLocaleString("pt-BR")}% ao mês.`;
      const reason = open.length === 1
        ? `Os dois décimos dos credores, como nas placas de Dabasir: pagar todo mês o combinado, sem falhar.${rate}`
        : `Os dois décimos dos credores, como nas placas de Dabasir: divididos na proporção do que cada um tem a receber (${pct}% das suas dívidas).${rate}`;
      item.remaining -= give("creditor", item.creditor.id, item.creditor.name, shares[index], "credores", reason);
    });
  };
  const byRate = (a: SimCreditor, b: SimCreditor) => (a.rate === null ? 1 : 0) - (b.rate === null ? 1 : 0) || (b.rate ?? 0) - (a.rate ?? 0) || a.remaining - b.remaining;

  if (ctx.mode === "dabasir") {
    const byPriority = (a: SimGoal, b: SimGoal) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.deadline ?? Infinity) - (b.deadline ?? Infinity);
    /* 1. O décimo. */
    const tenthReason = "O décimo: de cada dez moedas que entram, uma é sua e fica guardada, antes de pagar qualquer pessoa.";
    cap = ctx.tenth;
    fillReserve(ctx.reserveMin, "decimo", `${tenthReason} Começa pela reserva de ${RESERVE_MIN_MONTHS} mês de gastos, que protege o que você guardou.`);
    for (const item of datedGoals(["alta", "media"])) keepDeadline(item, "decimo");
    for (const item of datedGoals(["baixa"])) keepDeadline(item, "decimo");
    fillReserve(ctx.reserveFull, "decimo", `${tenthReason} Completa a reserva até ${RESERVE_FULL_MONTHS} meses de gastos.`);
    for (const item of state.goals.filter(goal => !goal.reserve && goal.saved < goal.target).sort(byPriority))
      item.saved += give("goal", item.goal.id, item.goal.title, item.target - item.saved, "decimo", tenthReason);
    /* 2. Os dois décimos dos credores. */
    cap = ctx.creditorsShare;
    payProportionally(state.creditors);
    /* 3. O que passa disso também é seu: guardar mais. */
    cap = Infinity;
    const moreReason = "Arkad ensina que a parte que é sua não pode ser menos que um décimo, mas pode ser mais, quanto você puder. O que sobra depois do décimo e dos credores fica guardado.";
    fillReserve(ctx.reserveMin, "guardar-mais", moreReason);
    fillReserve(ctx.reserveFull, "guardar-mais", moreReason);
    for (const item of state.goals.filter(goal => !goal.reserve && goal.saved < goal.target).sort(byPriority))
      item.saved += give("goal", item.goal.id, item.goal.title, item.target - item.saved, "guardar-mais", moreReason);
    /* 4. Tudo guardado: o resto aos credores. */
    payProportionally(state.creditors);
  }
  if (ctx.first && ctx.mode === "padrao") {
    const overdue = state.creditors.filter(item => item.remaining > 0 && /^\d{4}-\d{2}-\d{2}$/.test(item.creditor.dueDate ?? "") && item.creditor.dueDate! < ctx.today).sort(byRate);
    for (const item of overdue) item.remaining -= give("creditor", item.creditor.id, item.creditor.name, item.remaining, "atrasada", `Venceu em ${item.creditor.dueDate!.split("-").reverse().join("/")}: atraso soma multa e juros.`);
  }
  payCreditors(state.creditors.filter(item => item.remaining > 0 && item.rate !== null && item.rate >= VERY_EXPENSIVE_RATE).sort(byRate), "juros-altos");
  fillReserve(ctx.reserveMin, "reserva-minima", `Primeiro degrau da reserva: ${RESERVE_MIN_MONTHS} mês de gastos, para um imprevisto não virar dívida.`);
  for (const item of datedGoals(["alta", "media"])) keepDeadline(item, "prazo");
  payCreditors(state.creditors.filter(item => item.remaining > 0 && (item.rate === null || item.rate >= EXPENSIVE_RATE)).sort(byRate), "divida-cara");
  for (const item of datedGoals(["baixa"])) keepDeadline(item, "prazo-baixa");
  fillReserve(ctx.reserveFull, "reserva-completa", `Completa a reserva até ${RESERVE_FULL_MONTHS} meses de gastos.`);
  const open = state.goals.filter(item => !item.reserve && item.saved < item.target)
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || (a.target - a.saved) - (b.target - b.saved));
  for (const item of open) item.saved += give("goal", item.goal.id, item.goal.title, item.target - item.saved, "objetivo", item.deadline !== undefined ? "Adianta este objetivo com o que sobrou depois das prioridades." : `Objetivo sem prazo, prioridade ${item.priority === "media" ? "média" : item.priority}: recebe o que sobra depois das prioridades.`);
  payCreditors(state.creditors.filter(item => item.remaining > 0 && item.rate !== null && item.rate < EXPENSIVE_RATE).sort(byRate), "divida-barata");
  return result;
}

export interface AdvisorInput {
  months: CashflowMonth[];
  banks: Bank[];
  creditors: Creditor[];
  goals: Goal[];
  monthIndex: number;
  /** "dabasir": 10% guardar, 20% credores em proporção, o resto guardado. Padrão: "padrao". */
  mode?: AdvisorMode;
  now?: Date;
}

export function buildAdvisorPlan({ months, banks, creditors, goals, monthIndex, mode = "padrao", now = new Date() }: AdvisorInput): AdvisorPlan | null {
  const month = months[monthIndex];
  const period = month ? cashflowPeriod(month) : undefined;
  if (!month || period === undefined) return null;
  const today = dateInSaoPaulo(now);
  const surplus = cents(forecastSurplus(month, banks));
  const income = cents(monthIncome(month));
  const contributed = new Map(goals.map(goal => [goal.id, contributedIn(goal, period)]));
  const alreadySetAside = [...contributed.values()].reduce((sum, value) => sum + value, 0);
  /* Sem margem de segurança: a sobra prevista vem do Fluxo, que a pessoa mantém atualizado. */
  const free = Math.max(0, surplus - alreadySetAside);
  const monthlyCost = cents(averageMonthOutflow(months, banks));
  /* Metas da reserva arredondadas para cima, em reais inteiros. */
  const reserveMin = Math.ceil(monthlyCost * RESERVE_MIN_MONTHS / 100) * 100;
  const reserveFull = Math.ceil(monthlyCost * RESERVE_FULL_MONTHS / 100) * 100;

  /* Meses seguintes: o que estiver lançado no Fluxo; sem renda lançada, a média livre dos três últimos meses com renda. */
  const withIncome = months.map(item => ({ period: cashflowPeriod(item), item })).filter(row => row.period !== undefined && row.period <= period && monthIncome(row.item) > 0).sort((a, b) => a.period! - b.period!).slice(-3);
  const baseline = withIncome.length ? Math.max(0, Math.round(withIncome.reduce((sum, row) => sum + cents(forecastSurplus(row.item, banks)), 0) / withIncome.length)) : 0;
  const freeFor = (target: number) => {
    const found = months.find(item => cashflowPeriod(item) === target);
    return found && monthIncome(found) > 0 ? Math.max(0, cents(forecastSurplus(found, banks))) : baseline;
  };
  /* Partes de Dabasir de cada mês: sobre a renda lançada; sem renda lançada, sobre a média dos três últimos meses com renda. */
  const averageIncome = withIncome.length ? Math.round(withIncome.reduce((sum, row) => sum + cents(monthIncome(row.item)), 0) / withIncome.length) : 0;
  const incomeFor = (target: number) => {
    const found = months.find(item => cashflowPeriod(item) === target);
    return found && monthIncome(found) > 0 ? cents(monthIncome(found)) : averageIncome;
  };

  const reserveGoal = goals.find(isReserveGoal) ?? null;
  const state: SimState = {
    goals: goals.map(goal => ({ goal, saved: Math.max(0, cents(goal.savedAmount)), target: Math.max(0, cents(goal.targetAmount)), reserve: goal === reserveGoal, deadline: validDeadline(goal), priority: goalPriority(goal) })),
    creditors: creditors.map(creditor => ({ creditor, remaining: Math.max(0, cents(creditor.totalDebt) - cents(creditor.amountPaid)), rate: typeof creditor.interestRate === "number" && Number.isFinite(creditor.interestRate) && creditor.interestRate >= 0 ? creditor.interestRate : null })),
    newReserve: 0,
  };
  const startSaved = new Map(state.goals.map(item => [item.goal.id, item.saved]));
  const finish = new Map<string, number>();
  const debtFinish = new Map<string, number>();
  const startDebt = new Map(state.creditors.map(item => [item.creditor.id, item.remaining]));
  const allocatedUntilDeadline = new Map<string, number>();
  for (const item of state.goals) if (item.saved >= item.target) finish.set(item.goal.id, period);

  let allocations: AdvisorAllocation[] = [];
  for (let offset = 0; offset < HORIZON; offset++) {
    const current = period + offset;
    const monthAllocations = allocateMonth(state, offset === 0 ? free : freeFor(current), { period: current, first: offset === 0, today, reserveMin, reserveFull, contributed, mode,
      tenth: offset === 0 ? Math.max(0, Math.round(income * DABASIR_TENTH) - alreadySetAside) : Math.round(incomeFor(current) * DABASIR_TENTH),
      creditorsShare: Math.round((offset === 0 ? income : incomeFor(current)) * DABASIR_CREDITORS) });
    if (offset === 0) allocations = monthAllocations;
    for (const entry of monthAllocations) {
      const sim = state.goals.find(item => item.goal.id === entry.targetId);
      if (entry.kind === "goal" && sim?.deadline !== undefined && current <= sim.deadline) allocatedUntilDeadline.set(sim.goal.id, (allocatedUntilDeadline.get(sim.goal.id) ?? 0) + entry.amount);
    }
    for (const item of state.goals) if (!finish.has(item.goal.id) && item.saved >= item.target) finish.set(item.goal.id, current);
    for (const item of state.creditors) if (!debtFinish.has(item.creditor.id) && item.remaining <= 0) debtFinish.set(item.creditor.id, current);
    if (state.goals.every(item => item.saved >= item.target) && state.creditors.every(item => item.remaining <= 0)) break;
  }

  const outlooks: GoalOutlook[] = state.goals.map(item => {
    const goal = item.goal;
    const saved = startSaved.get(goal.id) ?? 0;
    const remaining = Math.max(0, item.target - saved);
    const done = contributed.get(goal.id) ?? 0;
    const deadline = item.deadline;
    const monthsLeft = deadline !== undefined ? deadline - period + 1 : undefined;
    const requiredMonthly = deadline !== undefined && remaining > 0 ? (monthsLeft! <= 0 ? remaining + done : Math.ceil((remaining + done) / monthsLeft!)) : undefined;
    const thisMonth = allocations.filter(entry => entry.kind === "goal" && entry.targetId === goal.id).reduce((sum, entry) => sum + entry.amount, 0);
    const finishPeriod = finish.get(goal.id) ?? null;
    const status: GoalOutlookStatus = remaining <= 0 ? "concluido"
      : finishPeriod === null ? "longe"
      : deadline === undefined ? "sem-prazo"
      : finishPeriod <= deadline ? "no-prazo" : "atrasado";
    return {
      goal, isReserve: item.reserve, remaining: reais(remaining), deadline, monthsLeft, requiredMonthly: requiredMonthly !== undefined ? reais(requiredMonthly) : undefined,
      thisMonth: reais(thisMonth), alreadyThisMonth: reais(done), finishPeriod, status,
      delayMonths: status === "atrasado" ? finishPeriod! - deadline! : status === "longe" && deadline !== undefined ? HORIZON : 0,
    };
  });

  const debts: DebtOutlook[] = state.creditors.filter(item => (startDebt.get(item.creditor.id) ?? 0) > 0).map(item => ({
    creditor: item.creditor, remaining: reais(startDebt.get(item.creditor.id) ?? 0), rate: item.rate,
    thisMonth: reais(allocations.filter(entry => entry.kind === "creditor" && entry.targetId === item.creditor.id).reduce((sum, entry) => sum + entry.amount, 0)),
    finishPeriod: debtFinish.get(item.creditor.id) ?? null,
  }));

  const allocated = allocations.reduce((sum, entry) => sum + entry.amount, 0);
  const reserveSaved = reserveGoal ? cents(reserveGoal.savedAmount) : 0;
  const alerts: AdvisorAlert[] = [];
  const hasData = month.incomes.length > 0 || month.expenses.length > 0;
  const tags: AdvisorTag[] = [];

  if (hasData && surplus <= 0) {
    alerts.push({ id: "sem-sobra", tone: "aviso", text: surplus < 0 ? `${month.month} fecha ${moneyText(reais(-surplus))} no negativo. Antes de guardar, revise as saídas ou adie o que não é essencial.` : "Este mês não sobra nada. O melhor é proteger o caixa e não assumir novas compras." });
    tags.push("aperto");
  }
  const living = Math.round(income * DABASIR_LIVING);
  if (mode === "dabasir" && hasData && income > 0 && income - surplus > living) {
    alerts.push({ id: "sete-decimos", tone: "aviso", text: `Dabasir vivia com sete décimos da renda: ${moneyText(reais(living))}. As saídas de ${month.month.toLocaleLowerCase("pt-BR")} somam ${moneyText(reais(income - surplus))}, ${Math.round((income - surplus) / income * 100)}% da renda. Para seguir a regra, seriam ${moneyText(reais(income - surplus - living))} a menos.` });
  }
  for (const outlook of outlooks) {
    if (outlook.status === "atrasado") {
      const deadline = outlook.deadline!;
      const average = outlook.monthsLeft! > 0 ? reais(Math.round((allocatedUntilDeadline.get(outlook.goal.id) ?? 0) / outlook.monthsLeft!)) : 0;
      alerts.push({ id: `atraso-${outlook.goal.id}`, tone: "aviso", text: `${outlook.goal.title}: no ritmo previsto fica pronto em ${periodLabel(outlook.finishPeriod!)}, ${outlook.delayMonths} ${outlook.delayMonths === 1 ? "mês" : "meses"} depois do prazo. Para cumprir ${periodLabel(deadline)} seriam ${moneyText(outlook.requiredMonthly ?? 0)} por mês; o plano consegue separar cerca de ${moneyText(average)}. Aumente a sobra, reduza o valor ou mude o prazo para ${periodLabel(outlook.finishPeriod!)}.` });
      if (!tags.includes("prazo")) tags.push("prazo");
    } else if (outlook.status === "longe" && baseline > 0) {
      alerts.push({ id: `longe-${outlook.goal.id}`, tone: "aviso", text: `${outlook.goal.title}: com a sobra atual, não fica pronto nos próximos 10 anos. Vale rever o valor ou aumentar a sobra mensal.` });
      if (!tags.includes("prazo")) tags.push("prazo");
    }
    if (outlook.deadline !== undefined && outlook.monthsLeft! <= 0 && outlook.remaining > 0) alerts.push({ id: `vencido-${outlook.goal.id}`, tone: "aviso", text: `O prazo de ${outlook.goal.title} (${periodLabel(outlook.deadline)}) já passou. Defina um novo mês para o consultor recalcular.` });
  }
  if (allocations.some(entry => entry.step === "atrasada" || entry.step === "juros-altos" || entry.step === "divida-cara" || entry.step === "credores")) tags.push("divida");
  const noRate = creditors.filter(creditor => Math.max(0, cents(creditor.totalDebt) - cents(creditor.amountPaid)) > 0 && !(typeof creditor.interestRate === "number" && Number.isFinite(creditor.interestRate)));
  if (noRate.length) alerts.push({ id: "sem-taxa", tone: "dica", text: `Informe a taxa de juros de ${noRate.map(item => item.name).join(", ")} em Dívidas: sem ela, o consultor não sabe qual dívida custa mais.` });
  if (monthlyCost > 0 && !reserveGoal) {
    alerts.push({ id: "sem-reserva", tone: "dica", text: `Você ainda não tem uma reserva de emergência. O recomendado é ${RESERVE_FULL_MONTHS} meses de gastos: cerca de ${moneyText(reais(reserveFull))}.` });
    tags.push("reserva");
  } else if (reserveGoal && reserveSaved < reserveMin) {
    tags.push("reserva");
  }
  if (reserveGoal && monthlyCost > 0 && cents(reserveGoal.targetAmount) < reserveFull) alerts.push({ id: "reserva-baixa", tone: "dica", text: `A meta da sua reserva (${moneyText(reserveGoal.targetAmount)}) cobre ${(cents(reserveGoal.targetAmount) / monthlyCost).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${cents(reserveGoal.targetAmount) / monthlyCost < 2 ? "mês" : "meses"} de gastos. O recomendado são ${RESERVE_FULL_MONTHS} meses: ${moneyText(reais(reserveFull))}.` });
  if (goals.some(goal => /carro|ve[ií]culo|moto\b|automóvel/i.test(goal.title) && cents(goal.savedAmount) < cents(goal.targetAmount))) tags.push("consumo");

  const saving = allocations.filter(entry => entry.kind !== "creditor").reduce((sum, entry) => sum + entry.amount, 0) + alreadySetAside;
  const savingsRate = income > 0 ? saving / income : null;
  if (savingsRate !== null && savingsRate < 0.1 && hasData && surplus > 0) tags.push("constancia");
  tags.push("geral");

  return {
    mode, period, hasData, income: reais(income), surplus: reais(surplus), alreadySetAside: reais(alreadySetAside), free: reais(free),
    allocations: allocations.map(entry => ({ ...entry, amount: reais(entry.amount) })),
    unallocated: reais(free - allocated),
    outlooks, debts, alerts,
    reserve: { goalId: reserveGoal?.id ?? null, saved: reais(reserveSaved), minimum: reais(reserveMin), full: reais(reserveFull), monthsCovered: monthlyCost > 0 ? reserveSaved / monthlyCost : null, monthlyCost: reais(monthlyCost) },
    baselineFree: reais(baseline),
    savingsRate,
    tags: [...new Set(tags)],
  };
}

export { NEW_RESERVE_ID };
