import type { Bank } from "@/data/financialData";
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

export interface CareerMonth { period: number; income: number; severance: number; expenses: number; installments: number; balance: number }
export interface CareerCandidate { period: number; starting: number; lowest: number; lowestPeriod: number; ending: number; timeline: CareerMonth[] }

/*
 * Projeção da saída do trabalho.
 * - O mês atual é um mês de trabalho: entra a renda atual, saem os custos fixos e as parcelas que
 *   vencem nele (com as atrasadas). "Guardado hoje" é o que já está guardado, sem o salário deste mês.
 * - Cada mês seguinte é testado como mês de saída: a reserva começa com o acumulado até ali mais a
 *   rescisão e precisa ficar acima do mínimo nos 12 meses seguintes.
 * - As parcelas de cartões e empréstimos entram sozinhas, mês a mês, somadas aos custos fixos.
 * - Faltar dinheiro antes da saída não bloqueia os meses seguintes: vira um aviso à parte.
 */
export function careerProjection(plan: CareerPlan, banks: Bank[], withInsurance = false, nowPeriod = saoPauloPeriod()) {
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
  const installmentsIn = (period: number) => period === nowPeriod ? overdue : scheduled.get(period) ?? 0;
  const fixed = cents(plan.monthlyExpenses);
  const floor = fixed * plan.reserveMonths;
  const workingMonth = (period: number) => cents(plan.currentIncome) - fixed - installmentsIn(period);

  /* Fim do mês atual, ainda trabalhando. */
  let available = cents(plan.savings) + workingMonth(nowPeriod);
  let employedLow = { period: nowPeriod, balance: available };
  const candidates: CareerCandidate[] = [];
  let best: CareerCandidate | null = null;
  for (let offset = 1; offset <= 36; offset++) {
    const exit = nowPeriod + offset;
    const starting = available + cents(plan.severance);
    let balance = starting, lowest = starting, lowestPeriod = exit;
    const timeline: CareerMonth[] = [];
    for (let post = 0; post < 12; post++) {
      const benefitWindow = withInsurance && post >= plan.insuranceDelay && post < plan.insuranceDelay + plan.insuranceInstallments;
      // A hypothetical benefit is never combined with income from the new activity.
      const income = benefitWindow ? cents(plan.insuranceAmount) : post >= plan.newIncomeDelay ? cents(plan.newIncome) : 0;
      const installments = installmentsIn(exit + post);
      balance += income - fixed - installments;
      if (balance < lowest) { lowest = balance; lowestPeriod = exit + post; }
      timeline.push({ period: exit + post, income: income / 100, severance: post === 0 ? plan.severance : 0, expenses: plan.monthlyExpenses, installments: installments / 100, balance: balance / 100 });
    }
    const candidate = { period: exit, starting: starting / 100, lowest: lowest / 100, lowestPeriod, ending: balance / 100, timeline };
    if (unknown === 0 && lowest >= floor) candidates.push(candidate);
    if (!best || lowest / 100 > best.lowest) best = candidate;
    available += workingMonth(exit);
    if (available < employedLow.balance) employedLow = { period: exit, balance: available };
  }
  const upcoming = Array.from({ length: 12 }, (_, index) => ({ period: nowPeriod + index, amount: installmentsIn(nowPeriod + index) / 100 }));
  const first = candidates[0] ?? null;
  return {
    first,
    reserveTarget: floor / 100,
    overdue: overdue / 100,
    unknown,
    /** Parcelas de cartões e empréstimos dos próximos 12 meses, a partir do mês atual (com as atrasadas). */
    upcoming,
    /** Sem mês possível: a saída que chega mais perto, onde a reserva fica mais baixa e quanto falta. */
    closest: !first && best ? { period: best.period, lowest: best.lowest, lowestPeriod: best.lowestPeriod, shortfall: (floor - Math.round(best.lowest * 100)) / 100, timeline: best.timeline } : null,
    /** Continuando no trabalho: o mês em que o guardado fica mais baixo, se ficar negativo. */
    employedShortfall: employedLow.balance < 0 ? { period: employedLow.period, balance: employedLow.balance / 100 } : null,
  };
}
export function careerPeriodLabel(period: number) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Math.floor(period / 12), period % 12, 1)));
}
