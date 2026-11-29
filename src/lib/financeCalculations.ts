import type { Bank, Installment } from "@/data/financialData";
import { installmentPeriods } from "./installmentDates";

/** Informational count for a plan; other months may already have their own records. */
export function remainingInstallments(installment: Installment): number {
  // Older records use 0/0 for a single bill, not for an empty plan.
  const total = Math.max(1, Math.floor(installment.totalInstallments));
  const current = Math.max(1, Math.floor(installment.currentInstallment));
  const remaining = Math.max(0, total - current + 1);
  return Math.max(0, remaining - (installment.status === "pago" ? 1 : 0));
}

export function remainingBankDebt(bank: Bank): number {
  if (bank.status === "cancelado") return 0;
  return bank.installments.reduce(
    (sum, installment) => sum + (installment.status === "pago" ? 0 : installment.installmentAmount),
    0,
  );
}

function scheduledCardSpendingForMonth(banks: Bank[], month: number, year: number, includePaidCurrent: boolean): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return 0;
  const period = year * 12 + month - 1;
  return banks.reduce((total, bank) => {
    if (bank.status === "cancelado") return total;
    return total + bank.installments.reduce((sum, installment) => {
      return installmentPeriods(installment.dueDate)?.reference === period && (includePaidCurrent || installment.status !== "pago")
        ? sum + installment.installmentAmount
        : sum;
    }, 0);
  }, 0);
}

/** Paid installments still count in the cash flow reference month's spending. */
export function cardSpendingForMonth(banks: Bank[], month: number, year: number): number {
  return scheduledCardSpendingForMonth(banks, month, year, true);
}

/** Expected payments that have not already been marked paid. */
export function unpaidCardSpendingForMonth(banks: Bank[], month: number, year: number): number {
  return scheduledCardSpendingForMonth(banks, month, year, false);
}
