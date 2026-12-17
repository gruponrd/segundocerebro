import { describe, expect, it } from "vitest";
import type { CashflowMonth } from "@/data/financialData";
import { incomeGoalSummary, splitAnnualGoal } from "@/lib/incomeGoal";

const month = (name: string, year: number, incomes: CashflowMonth["incomes"]): CashflowMonth => ({ month: name, year, incomes, expenses: [] });
const period = (year: number, index: number) => year * 12 + index;

describe("splitAnnualGoal", () => {
  it("splits in cents and keeps the exact total", () => {
    const parts = splitAnnualGoal(60000.05);
    expect(parts.reduce((sum, value) => sum + Math.round(value * 100), 0)).toBe(6000005);
    expect(parts[0]).toBe(5000);
    expect(parts[11]).toBe(5000.01);
  });
  it("ignores negative totals", () => {
    expect(splitAnnualGoal(-10)).toEqual(Array(12).fill(0));
  });
});

describe("incomeGoalSummary", () => {
  const goals = Array(12).fill(5000);
  const months = [
    month("Dezembro", 2026, [{ label: "Salário", amount: 4000, paid: true, fixed: true }, { label: "13º", amount: 1250 }]),
    month("Janeiro", 2027, [{ label: "Salário", amount: 4000, paid: true, fixed: true }, { label: "Bônus", amount: 500, paid: false }]),
    month("Fevereiro", 2027, [{ label: "Salário", amount: 4200, paid: false, fixed: true }]),
  ];

  it("separates confirmed, launched and estimated income", () => {
    const summary = incomeGoalSummary(months, 2027, goals, period(2027, 1));
    expect(summary.goal).toBe(60000);
    expect(summary.months[0]).toMatchObject({ confirmed: 4000, pending: 500, estimated: 0, source: "lancado", isPast: true });
    expect(summary.months[1]).toMatchObject({ confirmed: 0, pending: 4200, estimated: 0, source: "lancado", isCurrent: true });
    // Março em diante: sem lançamentos, repete as entradas fixas do último mês com fixas (fevereiro).
    expect(summary.months[2]).toMatchObject({ estimated: 4200, source: "estimado" });
    expect(summary.estimateBase).toEqual({ amount: 4200, period: period(2027, 1) });
    expect(summary.confirmed).toBe(4000);
    expect(summary.pending).toBe(4700);
    expect(summary.estimated).toBe(4200 * 10);
    expect(summary.projected).toBe(4000 + 4700 + 42000);
    expect(summary.status).toBe("abaixo");
    expect(summary.projectedGap).toBe(50700 - 60000);
  });

  it("tracks the pace against the closed months", () => {
    const summary = incomeGoalSummary(months, 2027, goals, period(2027, 1));
    expect(summary.goalToDate).toBe(5000);
    expect(summary.confirmedToDate).toBe(4000);
    expect(summary.monthsLeft).toBe(11);
    expect(summary.remainingToConfirm).toBe(56000);
    expect(summary.neededPerMonth).toBeCloseTo(5090.91, 2);
  });

  it("does not estimate closed months without entries", () => {
    const summary = incomeGoalSummary([month("Janeiro", 2027, [{ label: "Salário", amount: 4000, paid: true, fixed: true }])], 2027, goals, period(2027, 5));
    expect(summary.months[2]).toMatchObject({ estimated: 0, source: "vazio", isPast: true });
    expect(summary.months[5]).toMatchObject({ estimated: 4000, source: "estimado", isCurrent: true });
  });

  it("projects a future year from the latest fixed income", () => {
    const summary = incomeGoalSummary(months.slice(0, 1), 2027, goals, period(2026, 11));
    expect(summary.months.every(row => row.source === "estimado" && row.estimated === 4000)).toBe(true);
    expect(summary.monthsLeft).toBe(12);
    expect(summary.goalToDate).toBe(0);
  });

  it("reports when the projection reaches the goal and when there is no goal", () => {
    expect(incomeGoalSummary(months, 2027, Array(12).fill(1000), period(2027, 1)).status).toBe("acima");
    expect(incomeGoalSummary(months, 2027, undefined, period(2027, 1)).status).toBe("sem-meta");
  });
});
