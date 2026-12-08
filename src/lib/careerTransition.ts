import type { Bank, CashflowMonth } from "@/data/financialData";
import { cashflowPeriod } from "./cashflowMonths";
import { saoPauloPeriod } from "@/lib/debtActionPlan";
import { installmentPeriods } from "./installmentDates";

export interface CareerPlan {
  savings: number; currentIncome: number; monthlyExpenses: number; newIncome: number;
  newIncomeDelay: number; reserveMonths: number; insuranceAmount: number; insuranceInstallments: number; insuranceDelay: number; severance: number;
}
export const DEFAULT_CAREER_PLAN: CareerPlan = { savings: 0, currentIncome: 0, monthlyExpenses: 0, newIncome: 0, newIncomeDelay: 0, reserveMonths: 6, insuranceAmount: 0, insuranceInstallments: 0, insuranceDelay: 1, severance: 0 };
export function normalizeCareerPlan(value: unknown): CareerPlan {
  const input = value && typeof value === "object" ? value as Partial<CareerPlan> : {};
  const bounded = (v: unknown, fallback: number, max: number, integer = false) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? (integer ? Math.floor(v) : Math.round(v * 100) / 100) : fallback;
  return { savings: bounded(input.savings, 0, 99999999), currentIncome: bounded(input.currentIncome, 0, 99999999), monthlyExpenses: bounded(input.monthlyExpenses, 0, 99999999), newIncome: bounded(input.newIncome, 0, 99999999), newIncomeDelay: bounded(input.newIncomeDelay, 0, 24, true), reserveMonths: bounded(input.reserveMonths, 6, 24, true), insuranceAmount: bounded(input.insuranceAmount, 0, 99999999), insuranceInstallments: bounded(input.insuranceInstallments, 0, 5, true), insuranceDelay: bounded(input.insuranceDelay, 1, 12, true), severance: bounded(input.severance, 0, 99999999) };
}

const cents = (n: number) => Math.round(n * 100);

/** Meses que a saída precisa aguentar, no mínimo, mesmo sem seguro informado. */
export const MIN_COVERED_MONTHS = 4;

/** expenses: saídas do Fluxo no mês; estimated: o mês não tem saídas lançadas e usa os custos fixos informados. */
export interface CareerMonth { period: number; income: number; insurance: number; severance: number; expenses: number; estimated: boolean; installments: number; balance: number }
export interface CareerCandidate { period: number; starting: number; lowest: number; lowestPeriod: number; ending: number; timeline: CareerMonth[] }

export const hasInsurance = (plan: CareerPlan) => plan.insuranceAmount > 0 && plan.insuranceInstallments > 0;

/*
 * Em que mês dá para sair do trabalho.
 * - O mês atual é um mês de trabalho: entra a renda atual, saem os custos fixos e as parcelas que
 *   vencem nele (com as atrasadas). "Guardado hoje" é o que já está guardado, sem o salário deste mês.
 * - Cada mês seguinte é testado como mês de saída, já sem a renda do emprego. No mês da saída entra a
 *   rescisão; depois, o seguro-desemprego nos meses informados.
 * - A saída serve quando o dinheiro não fica negativo em nenhum mês até a última parcela do seguro
 *   (no mínimo 4 meses). O que acontece depois disso não é exigido.
 * - Todo mês saem os lançamentos de saída do Fluxo daquele mês e as parcelas de cartões e empréstimos
 *   cadastradas em Cartões. Lançamentos e parcelas já marcados como pagos não saem de novo.
 *   Um mês sem nenhuma saída lançada no Fluxo usa os custos fixos informados no plano.
 * - A renda da nova atividade, se informada, entra fora dos meses de seguro (os dois não se somam).
 * - Faltar dinheiro antes da saída não bloqueia os meses seguintes: vira um aviso à parte.
 */
export function careerProjection(plan: CareerPlan, banks: Bank[], months: CashflowMonth[] = [], withInsurance = hasInsurance(plan), nowPeriod = saoPauloPeriod()) {
  /* Saídas lançadas no Fluxo, por mês. Só os meses com algum lançamento de saída entram aqui. */
  const flow = new Map<number, number>();
  for (const month of months) {
    const period = cashflowPeriod(month);
    if (period === undefined || period < nowPeriod || !month.expenses.length) continue;
    const open = month.expenses.reduce((sum, item) => sum + (!item.paid && Number.isFinite(item.amount) && item.amount > 0 ? cents(item.amount) : 0), 0);
    flow.set(period, (flow.get(period) ?? 0) + open);
  }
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
  const fixed = cents(plan.monthlyExpenses);
  const expensesIn = (period: number) => flow.get(period) ?? fixed;
  const coveredMonths = Math.max(MIN_COVERED_MONTHS, insured ? plan.insuranceDelay + plan.insuranceInstallments : 0);
  const workingMonth = (period: number) => cents(plan.currentIncome) - expensesIn(period) - installmentsIn(period);

  /* Fim do mês atual, ainda trabalhando. */
  let available = cents(plan.savings) + workingMonth(nowPeriod);
  let employedLow = { period: nowPeriod, balance: available };
  let first: CareerCandidate | null = null;
  let best: CareerCandidate | null = null;
  for (let offset = 1; offset <= 36 && !first; offset++) {
    const exit = nowPeriod + offset;
    const starting = available + cents(plan.severance);
    let balance = starting, lowest = Infinity, lowestPeriod = exit;
    const timeline: CareerMonth[] = [];
    for (let post = 0; post < coveredMonths; post++) {
      const benefit = insured && post >= plan.insuranceDelay && post < plan.insuranceDelay + plan.insuranceInstallments ? cents(plan.insuranceAmount) : 0;
      // A hypothetical benefit is never combined with income from the new activity.
      const income = !benefit && post >= plan.newIncomeDelay ? cents(plan.newIncome) : 0;
      const installments = installmentsIn(exit + post);
      const expenses = expensesIn(exit + post);
      balance += benefit + income - expenses - installments;
      if (balance < lowest) { lowest = balance; lowestPeriod = exit + post; }
      timeline.push({ period: exit + post, income: income / 100, insurance: benefit / 100, severance: post === 0 ? plan.severance : 0, expenses: expenses / 100, estimated: !flow.has(exit + post), installments: installments / 100, balance: balance / 100 });
    }
    const candidate = { period: exit, starting: starting / 100, lowest: lowest / 100, lowestPeriod, ending: balance / 100, timeline };
    if (unknown === 0 && lowest >= 0) first = candidate;
    if (!best || candidate.lowest > best.lowest) best = candidate;
    available += workingMonth(exit);
    if (available < employedLow.balance) employedLow = { period: exit, balance: available };
  }
  const upcoming = Array.from({ length: 12 }, (_, index) => {
    const period = nowPeriod + index;
    return { period, amount: installmentsIn(period) / 100, expenses: expensesIn(period) / 100, estimated: !flow.has(period) };
  });
  const flowPeriods = [...flow.keys()];
  return {
    first,
    insured,
    /** Quantos meses depois da saída precisam fechar sem ficar negativo. */
    coveredMonths,
    overdue: overdue / 100,
    unknown,
    /** Saídas dos próximos 12 meses, a partir do mês atual: parcelas de Cartões (amount, com as atrasadas) e saídas do Fluxo. */
    upcoming,
    /** Último mês com saídas lançadas no Fluxo; depois dele valem os custos fixos informados. */
    flowUntil: flowPeriods.length ? Math.max(...flowPeriods) : null,
    /** Este mês, ainda trabalhando: saídas do Fluxo, parcelas e o que sobra da renda atual. */
    thisMonth: { expenses: expensesIn(nowPeriod) / 100, estimated: !flow.has(nowPeriod), installments: installmentsIn(nowPeriod) / 100, surplus: workingMonth(nowPeriod) / 100 },
    /** Sem mês possível: a saída que chega mais perto, o mês mais apertado e quanto falta para não ficar negativo. */
    closest: !first && best ? { period: best.period, lowest: best.lowest, lowestPeriod: best.lowestPeriod, shortfall: -best.lowest, timeline: best.timeline } : null,
    /** Continuando no trabalho até a saída: o mês em que o guardado fica mais baixo, se ficar negativo. */
    employedShortfall: employedLow.balance < 0 && (!first || employedLow.period < first.period) ? { period: employedLow.period, balance: employedLow.balance / 100 } : null,
  };
}
export function careerPeriodLabel(period: number) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1)));
}
