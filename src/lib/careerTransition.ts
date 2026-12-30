import type { Bank, CashflowMonth } from "@/data/financialData";
import { cashflowPeriod } from "./cashflowMonths";
import { saoPauloPeriod } from "@/lib/debtActionPlan";
import { installmentPeriods } from "./installmentDates";

export interface CareerPlan {
  savings: number; currentIncome: number; monthlyExpenses: number; newIncome: number;
  newIncomeDelay: number; reserveMonths: number; insuranceAmount: number; insuranceInstallments: number; insuranceDelay: number; severance: number;
  /** Extra por mês depois da saída, somado ao seguro. Ausente quando não há. */
  extraIncome?: number;
}
export const DEFAULT_CAREER_PLAN: CareerPlan = { savings: 0, currentIncome: 0, monthlyExpenses: 0, newIncome: 0, newIncomeDelay: 0, reserveMonths: 6, insuranceAmount: 0, insuranceInstallments: 0, insuranceDelay: 1, severance: 0 };
export function normalizeCareerPlan(value: unknown): CareerPlan {
  const input = value && typeof value === "object" ? value as Partial<CareerPlan> : {};
  const bounded = (v: unknown, fallback: number, max: number, integer = false) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? (integer ? Math.floor(v) : Math.round(v * 100) / 100) : fallback;
  const extraIncome = bounded(input.extraIncome, 0, 99999999);
  return { ...(extraIncome > 0 ? { extraIncome } : {}), savings: bounded(input.savings, 0, 99999999), currentIncome: bounded(input.currentIncome, 0, 99999999), monthlyExpenses: bounded(input.monthlyExpenses, 0, 99999999), newIncome: bounded(input.newIncome, 0, 99999999), newIncomeDelay: bounded(input.newIncomeDelay, 0, 24, true), reserveMonths: bounded(input.reserveMonths, 6, 24, true), insuranceAmount: bounded(input.insuranceAmount, 0, 99999999), insuranceInstallments: bounded(input.insuranceInstallments, 0, 5, true), insuranceDelay: bounded(input.insuranceDelay, 1, 12, true), severance: bounded(input.severance, 0, 99999999) };
}

const cents = (n: number) => Math.round(n * 100);

/** Meses que a saída precisa aguentar, no mínimo, mesmo sem seguro informado. */
export const MIN_COVERED_MONTHS = 4;
/** Quantos meses de saída a página compara lado a lado. */
export const EXIT_OPTIONS = 8;

/** expenses: custos fixos do mês (as Saídas diretas dele no Fluxo); installments: lançamentos de Cartões; balance: o guardado no fim do mês, sem a rescisão; balanceWithoutInsurance: o mesmo, se o seguro não viesse. */
export interface CareerMonth { period: number; insurance: number; extra: number; expenses: number; installments: number; cost: number; balance: number; balanceWithoutInsurance: number }
export interface CareerCandidate {
  period: number;
  /** Guardado ao sair, sem a rescisão. */
  starting: number;
  lowest: number; lowestPeriod: number; ending: number;
  /** Extra por mês, além do informado, que falta para esta saída fechar sem usar a rescisão. Zero quando já fecha. */
  extraNeeded: number;
  timeline: CareerMonth[];
}

export const hasInsurance = (plan: CareerPlan) => plan.insuranceAmount > 0 && plan.insuranceInstallments > 0;

export interface FixedCostItem { label: string; amount: number; paid: boolean }
/** source: mês de onde vieram os lançamentos; total: soma deles; open: o que ainda falta sair no mês pedido. */
export interface FixedCosts { source: number; total: number; open: number; items: FixedCostItem[] }

/**
 * Custos fixos de cada mês: o total de "Saídas diretas" daquele mês no Fluxo. Assim um gasto pontual fica
 * só no mês em que foi lançado. Um mês ainda sem lançamentos repete o último mês anterior que tem algum;
 * se não houver, o primeiro seguinte. Devolve null quando não há nenhuma saída direta lançada.
 */
export function fixedCostsByMonth(months: CashflowMonth[]): ((period: number) => FixedCosts) | null {
  const entries = new Map<number, FixedCostItem[]>();
  for (const month of months) {
    const period = cashflowPeriod(month);
    if (period === undefined || entries.has(period)) continue;
    const items = month.expenses.filter(entry => Number.isFinite(entry.amount) && entry.amount > 0).map(entry => ({ label: entry.label || "Saída sem nome", amount: entry.amount, paid: entry.paid === true }));
    if (items.length) entries.set(period, items);
  }
  if (!entries.size) return null;
  const periods = [...entries.keys()].sort((a, b) => a - b);
  const sum = (items: FixedCostItem[]) => items.reduce((total, item) => total + cents(item.amount), 0) / 100;
  return period => {
    const source = periods.filter(item => item <= period).pop() ?? periods[0];
    const items = entries.get(source)!;
    const total = sum(items);
    /* O que já foi pago no próprio mês já saiu do guardado; num mês repetido, tudo ainda vai sair. */
    return { source, total, open: source === period ? sum(items.filter(item => !item.paid)) : total, items };
  };
}

/** Os custos fixos dos próximos meses, juntando os meses seguidos que têm os mesmos lançamentos. */
export function fixedCostGroups(months: CashflowMonth[], nowPeriod = saoPauloPeriod(), count = 12) {
  const fixedIn = fixedCostsByMonth(months);
  const groups: { from: number; to: number; costs: FixedCosts }[] = [];
  if (!fixedIn) return groups;
  const key = (costs: FixedCosts) => JSON.stringify([costs.open, costs.items.map(item => `${item.label.trim().toLowerCase()}|${cents(item.amount)}`).sort()]);
  for (let period = nowPeriod; period < nowPeriod + count; period++) {
    const costs = fixedIn(period);
    const last = groups[groups.length - 1];
    if (last && key(last.costs) === key(costs)) last.to = period;
    else groups.push({ from: period, to: period, costs });
  }
  return groups;
}

/*
 * Em que mês dá para sair do trabalho sem mexer na rescisão.
 * - Custo de cada mês = custos fixos + lançamentos de Cartões daquele mês. É a mesma conta antes e
 *   depois da saída. Custo fixo é o total de "Saídas diretas" daquele mês no Fluxo (ver
 *   fixedCostsByMonth); o que já foi pago nele não sai de novo.
 * - O mês atual é um mês de trabalho: entra a renda atual e saem os custos dele (com as parcelas
 *   atrasadas). "Guardado hoje" é o que já está guardado, sem o salário deste mês.
 * - Cada mês seguinte é testado como mês de saída, já sem a renda do emprego. A partir dele entram só
 *   o seguro-desemprego, nos meses informados, e o extra mensal, se houver.
 * - A rescisão nunca paga custo nenhum: fica inteira, como margem.
 * - A saída serve quando o guardado não fica negativo em nenhum mês até a última parcela do seguro
 *   (no mínimo 4 meses). O que acontece depois disso não é exigido.
 * - Faltar dinheiro antes da saída não bloqueia os meses seguintes: vira um aviso à parte.
 * - newIncome, newIncomeDelay e reserveMonths ficam guardados no plano, mas não entram na conta.
 */
export function careerProjection(plan: CareerPlan, banks: Bank[], months: CashflowMonth[] = [], withInsurance = hasInsurance(plan), nowPeriod = saoPauloPeriod()) {
  const fixedIn = fixedCostsByMonth(months);
  const scheduled = new Map<number, number>();
  let overdue = 0, unknown = 0;
  for (const bank of banks) {
    if (bank.status === "cancelado") continue;
    for (const item of bank.installments) {
      if (item.status === "pago") continue;
      if (!Number.isFinite(item.installmentAmount) || item.installmentAmount < 0) { unknown++; continue; }
      if (item.installmentAmount === 0) continue;
      const schedule = installmentPeriods(item.dueDate);
      if (!schedule) { unknown++; continue; }
      const period = schedule.reference;
      if (period <= nowPeriod || item.status === "atrasado") overdue += cents(item.installmentAmount);
      else scheduled.set(period, (scheduled.get(period) ?? 0) + cents(item.installmentAmount));
    }
  }
  const insured = withInsurance && hasInsurance(plan);
  const installmentsIn = (period: number) => period === nowPeriod ? overdue : scheduled.get(period) ?? 0;
  const expensesIn = (period: number) => cents(fixedIn ? fixedIn(period).open : plan.monthlyExpenses);
  const coveredMonths = Math.max(MIN_COVERED_MONTHS, insured ? plan.insuranceDelay + plan.insuranceInstallments : 0);
  const workingMonth = (period: number) => cents(plan.currentIncome) - expensesIn(period) - installmentsIn(period);

  /* Fim do mês atual, ainda trabalhando. */
  let available = cents(plan.savings) + workingMonth(nowPeriod);
  let employedLow = { period: nowPeriod, balance: available };
  const extra = cents(plan.extraIncome ?? 0);
  const candidates: CareerCandidate[] = [];
  let first: CareerCandidate | null = null;
  let best: CareerCandidate | null = null;
  /* Depois de achar o primeiro mês, continua até completar a lista de saídas para comparar. */
  for (let offset = 1; offset <= 36 && !(first && offset > EXIT_OPTIONS); offset++) {
    const exit = nowPeriod + offset;
    let balance = available, uninsured = available, lowest = Infinity, lowestPeriod = exit, extraNeeded = 0;
    const timeline: CareerMonth[] = [];
    for (let post = 0; post < coveredMonths; post++) {
      const benefit = insured && post >= plan.insuranceDelay && post < plan.insuranceDelay + plan.insuranceInstallments ? cents(plan.insuranceAmount) : 0;
      const installments = installmentsIn(exit + post);
      const expenses = expensesIn(exit + post);
      balance += benefit + extra - expenses - installments;
      uninsured += extra - expenses - installments;
      extraNeeded = Math.max(extraNeeded, Math.ceil(-balance / (post + 1)));
      if (balance < lowest) { lowest = balance; lowestPeriod = exit + post; }
      timeline.push({ period: exit + post, insurance: benefit / 100, extra: extra / 100, expenses: expenses / 100, installments: installments / 100, cost: (expenses + installments) / 100, balance: balance / 100, balanceWithoutInsurance: uninsured / 100 });
    }
    const candidate = { period: exit, starting: available / 100, lowest: lowest / 100, lowestPeriod, ending: balance / 100, extraNeeded: extraNeeded / 100, timeline };
    candidates.push(candidate);
    if (!first && unknown === 0 && lowest >= 0) first = candidate;
    if (!best || candidate.lowest > best.lowest) best = candidate;
    available += workingMonth(exit);
    if (available < employedLow.balance && (!first || exit < first.period)) employedLow = { period: exit, balance: available };
  }
  const upcoming = Array.from({ length: 12 }, (_, index) => {
    const period = nowPeriod + index;
    return { period, amount: installmentsIn(period) / 100, expenses: expensesIn(period) / 100 };
  });
  return {
    first,
    /** As próximas saídas possíveis, mês a mês, para comparar quanto extra falta em cada uma. */
    options: unknown === 0 ? candidates.slice(0, EXIT_OPTIONS) : [],
    insured,
    /** Quantos meses depois da saída precisam fechar sem ficar negativo. */
    coveredMonths,
    overdue: overdue / 100,
    unknown,
    /** Saídas dos próximos 12 meses, a partir do mês atual: parcelas de Cartões (amount, com as atrasadas) e custos fixos. */
    upcoming,
    /** Verdadeiro quando os custos fixos vêm das Saídas diretas do Fluxo; sem nenhuma, vale o valor do plano. */
    fixedFromFlow: fixedIn !== null,
    /** Este mês, ainda trabalhando: custos fixos ainda não pagos, parcelas e o que sobra da renda atual. */
    thisMonth: { expenses: expensesIn(nowPeriod) / 100, installments: installmentsIn(nowPeriod) / 100, surplus: workingMonth(nowPeriod) / 100 },
    /** Sem mês possível: a saída que chega mais perto, o mês mais apertado e quanto falta para não ficar negativo. */
    closest: !first && best ? { ...best, shortfall: -best.lowest } : null,
    /** Continuando no trabalho até a saída: o mês em que o guardado fica mais baixo, se ficar negativo. */
    employedShortfall: employedLow.balance < 0 && (!first || employedLow.period < first.period) ? { period: employedLow.period, balance: employedLow.balance / 100 } : null,
  };
}
export function careerPeriodLabel(period: number) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1)));
}
