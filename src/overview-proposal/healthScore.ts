import { useMemo } from "react";
import { useFinanceStore } from "@/stores/financeStore";
import { unpaidCardSpendingForMonth } from "@/lib/financeCalculations";

export const HEALTH_STAGES = [
  { label: "Atenção", range: "0–39", color: "hsl(var(--expense))", start: 0, end: 39 },
  { label: "Em equilíbrio", range: "40–69", color: "hsl(var(--warning))", start: 40, end: 69 },
  { label: "Saudável", range: "70–100", color: "hsl(var(--income))", start: 70, end: 100 },
];

/** Indicador do app (0–100) a partir de saldo, dívida, credores, objetivos e economia. */
export function useHealthScore() {
  const store = useFinanceStore();

  const { score, tips } = useMemo(() => {
    const factors: { name: string; score: number; weight: number }[] = [];

    // Dynamic debt: only pending installments + remaining creditors (updates as bills get paid)
    const pendingBankDebt = store.banks.reduce((sum, b) => sum + b.limitUsed, 0);
    const pendingCardExpensesMonth = (() => {
      const MONTH_MAP: Record<string, number> = { "Janeiro":1,"Fevereiro":2,"Março":3,"Abril":4,"Maio":5,"Junho":6,"Julho":7,"Agosto":8,"Setembro":9,"Outubro":10,"Novembro":11,"Dezembro":12 };
      const monthNum = MONTH_MAP[store.currentCashflow.month];
      const year = store.currentCashflow.year;
      if (!monthNum) return store.cardExpensesForMonth;
      return unpaidCardSpendingForMonth(store.banks, monthNum, year);
    })();
    const dynamicTotalDebt = pendingBankDebt + (store.totalCreditorsDebt - store.totalCreditorsPaid);

    // 1. Balance ratio (only pending expenses count against income)
    const balanceRatio = store.totalIncome > 0
      ? Math.max(0, Math.min(((store.totalIncome - store.totalExpense + store.cardExpensesForMonth - pendingCardExpensesMonth) / store.totalIncome) * 100, 100))
      : 0;
    factors.push({ name: "Saldo", score: balanceRatio, weight: 0.3 });

    // 2. Debt-to-income ratio (lower is better) — uses dynamic debt
    const dti = store.totalIncome > 0
      ? Math.min(dynamicTotalDebt / (store.totalIncome * 6), 1)
      : 1;
    factors.push({ name: "Dívida/Renda", score: (1 - dti) * 100, weight: 0.25 });

    // 3. Creditors paid ratio
    const creditorTotal = store.totalCreditorsDebt;
    const creditorScore = creditorTotal > 0
      ? (store.totalCreditorsPaid / creditorTotal) * 100
      : 50;
    factors.push({ name: "Credores", score: creditorScore, weight: 0.2 });

    // 4. Goals progress
    const goalsScore = store.goals.length > 0
      ? store.goals.reduce((acc, g) => acc + Math.min((g.savedAmount / g.targetAmount) * 100, 100), 0) / store.goals.length
      : 50;
    factors.push({ name: "Objetivos", score: goalsScore, weight: 0.15 });

    // 5. Savings potential
    const savingsScore = store.totalIncome > 0
      ? Math.min(Math.max(store.expectedBalance / store.totalIncome, 0) * 100, 100)
      : 0;
    factors.push({ name: "Poupança", score: savingsScore, weight: 0.1 });

    const weighted = factors.reduce((acc, f) => acc + f.score * f.weight, 0);
    const finalScore = Math.round(Math.max(0, Math.min(100, weighted)));

    const tips: string[] = [];
    if (balanceRatio < 20) tips.push("Suas despesas estão muito próximas da sua renda");
    if (dti > 0.5) tips.push("Sua dívida está alta em relação à renda");
    if (goalsScore < 30) tips.push("Foque em avançar seus objetivos financeiros");
    if (finalScore >= 70) tips.push("Continue assim! Sua saúde financeira está boa");

    return { score: finalScore, tips };
  }, [store.banks, store.goals, store.totalIncome, store.totalExpense, store.cardExpensesForMonth, store.expectedBalance, store.totalCreditorsDebt, store.totalCreditorsPaid, store.currentCashflow]);

  const hasRecords = store.banks.length || store.creditors.length || store.goals.length || store.incomeSources.length || store.salary || store.cashflowMonths.some(month => month.incomes.length || month.expenses.length);
  const stageIndex = score < 40 ? 0 : score < 70 ? 1 : 2;
  return { score, tips, hasRecords: !!hasRecords, stageIndex, stage: HEALTH_STAGES[stageIndex] };
}
