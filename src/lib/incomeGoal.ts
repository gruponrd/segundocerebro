import type { CashflowItem, CashflowMonth } from "@/data/financialData";
import { cashflowPeriod } from "@/lib/cashflowMonths";
import { annualGoalsForYear } from "@/lib/annualIncome";

/**
 * Meta de faturamento do ano: compara a meta mensal com as entradas do Fluxo de caixa.
 *
 * - Confirmado: entradas marcadas como recebidas.
 * - Lançado: entradas registradas no Fluxo e ainda não confirmadas.
 * - Estimado: só para o mês atual e os futuros sem nenhuma entrada lançada; repete as
 *   entradas fixas (marcadas FIXO) do último mês que tem entradas fixas. Nunca é gravado.
 *
 * Somente leitura: não altera lançamentos nem metas.
 */
export type IncomeGoalMonthSource = "lancado" | "estimado" | "vazio";

export interface IncomeGoalMonth {
  index: number;
  period: number;
  goal: number;
  confirmed: number;
  pending: number;
  estimated: number;
  /** confirmado + lançado + estimado */
  projected: number;
  source: IncomeGoalMonthSource;
  isPast: boolean;
  isCurrent: boolean;
}

export type IncomeGoalStatus = "sem-meta" | "acima" | "abaixo";

export interface IncomeGoalSummary {
  year: number;
  months: IncomeGoalMonth[];
  goal: number;
  confirmed: number;
  pending: number;
  estimated: number;
  projected: number;
  /** Projeção menos meta. Positivo: sobra; negativo: falta. */
  projectedGap: number;
  /** Quanto ainda falta confirmar para bater a meta. */
  remainingToConfirm: number;
  /** Meta dos meses já encerrados do ano. */
  goalToDate: number;
  confirmedToDate: number;
  /** Meses do ano que ainda podem receber (o atual e os seguintes). */
  monthsLeft: number;
  /** Média mensal necessária, a partir de agora, para completar a meta. */
  neededPerMonth: number;
  status: IncomeGoalStatus;
  /** Base usada para os meses estimados. */
  estimateBase: { amount: number; period: number } | null;
}

const toCents = (value: number) => (Number.isFinite(value) ? Math.round(value * 100) : 0);
const sumCents = (items: CashflowItem[]) => items.reduce((total, item) => total + toCents(item.amount), 0);

/** Distribui um valor anual em 12 meses, em centavos, com o resto nos últimos meses. */
export function splitAnnualGoal(total: number): number[] {
  const cents = Math.max(0, toCents(total));
  const base = Math.floor(cents / 12);
  const rest = cents - base * 12;
  return Array.from({ length: 12 }, (_, index) => (base + (index >= 12 - rest ? 1 : 0)) / 100);
}

export function incomeGoalSummary(months: CashflowMonth[], year: number, savedGoals: unknown, nowPeriod: number): IncomeGoalSummary {
  const goals = annualGoalsForYear(savedGoals);
  const byPeriod = new Map<number, CashflowMonth>();
  for (const month of months) {
    const period = cashflowPeriod(month);
    if (period !== undefined && Array.isArray(month.incomes)) byPeriod.set(period, month);
  }

  // Base das estimativas: entradas fixas do último mês, até o mês estimado, que tenha alguma.
  const fixedByPeriod = [...byPeriod.entries()]
    .map(([period, month]) => ({ period, cents: sumCents(month.incomes.filter(item => item.fixed === true)) }))
    .filter(row => row.cents > 0)
    .sort((a, b) => a.period - b.period);
  // Sem nenhum mês fixo anterior, usa o primeiro posterior.
  const fixedBaseFor = (period: number) => {
    let found: { period: number; cents: number } | undefined;
    for (const row of fixedByPeriod) if (row.period <= period) found = row;
    return found ?? fixedByPeriod[0];
  };

  let estimateBase: IncomeGoalSummary["estimateBase"] = null;
  const rows: IncomeGoalMonth[] = goals.map((goal, index) => {
    const period = year * 12 + index;
    const month = byPeriod.get(period);
    const incomes = month?.incomes ?? [];
    const confirmed = sumCents(incomes.filter(item => item.paid === true));
    const pending = sumCents(incomes.filter(item => item.paid !== true));
    const isPast = period < nowPeriod;
    const isCurrent = period === nowPeriod;
    let estimated = 0;
    let source: IncomeGoalMonthSource = incomes.length ? "lancado" : "vazio";
    if (!incomes.length && !isPast) {
      const base = fixedBaseFor(period);
      if (base) {
        estimated = base.cents;
        source = "estimado";
        if (!estimateBase || base.period > estimateBase.period) estimateBase = { amount: base.cents / 100, period: base.period };
      }
    }
    return {
      index, period, goal: toCents(goal) / 100,
      confirmed: confirmed / 100, pending: pending / 100, estimated: estimated / 100,
      projected: (confirmed + pending + estimated) / 100,
      source, isPast, isCurrent,
    };
  });

  const total = (pick: (row: IncomeGoalMonth) => number) => rows.reduce((sum, row) => sum + toCents(pick(row)), 0);
  const goal = total(row => row.goal);
  const confirmed = total(row => row.confirmed);
  const pending = total(row => row.pending);
  const estimated = total(row => row.estimated);
  const projected = confirmed + pending + estimated;
  const goalToDate = rows.filter(row => row.isPast).reduce((sum, row) => sum + toCents(row.goal), 0);
  const confirmedToDate = rows.filter(row => row.isPast).reduce((sum, row) => sum + toCents(row.confirmed), 0);
  const monthsLeft = rows.filter(row => !row.isPast).length;
  const remainingToConfirm = Math.max(0, goal - confirmed);
  const neededPerMonth = monthsLeft ? Math.ceil(remainingToConfirm / monthsLeft) : 0;
  const status: IncomeGoalStatus = goal <= 0 ? "sem-meta" : projected >= goal ? "acima" : "abaixo";

  return {
    year, months: rows,
    goal: goal / 100, confirmed: confirmed / 100, pending: pending / 100, estimated: estimated / 100,
    projected: projected / 100, projectedGap: (projected - goal) / 100,
    remainingToConfirm: remainingToConfirm / 100,
    goalToDate: goalToDate / 100, confirmedToDate: confirmedToDate / 100,
    monthsLeft, neededPerMonth: neededPerMonth / 100, status, estimateBase,
  };
}
