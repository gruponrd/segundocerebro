import type { Bank, CashflowMonth, Creditor, Installment } from "@/data/financialData";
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

/* ───────────────────────────── Definições únicas ─────────────────────────────
 * Cada número que aparece em mais de uma tela tem um único cálculo e um único
 * nome. Quando uma tela precisa de outro recorte, ele recebe outro nome
 * (ver FINANCE_TERMS) em vez de reutilizar "renda", "sobra" ou "dívida".
 */

const MONTH_NAMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const toCents = (value: number) => (Number.isFinite(value) ? Math.round(value * 100) : 0);
const fromCents = (value: number) => value / 100;
const sumAmounts = (items: { amount: number }[]) => fromCents(items.reduce((sum, item) => sum + toCents(item.amount), 0));

/** Renda do mês: todas as entradas lançadas no Fluxo para o mês (recebidas ou não). */
export function monthIncome(month: CashflowMonth | undefined): number {
  return month ? sumAmounts(month.incomes) : 0;
}

/** Saídas do mês: despesas lançadas no Fluxo + parcelas de cartões/empréstimos cujo mês de referência é este. */
export function monthOutflow(month: CashflowMonth | undefined, banks: Bank[]): number {
  if (!month) return 0;
  const monthNumber = MONTH_NAMES.indexOf(month.month) + 1;
  const cards = monthNumber > 0 ? cardSpendingForMonth(banks, monthNumber, month.year) : 0;
  return fromCents(toCents(sumAmounts(month.expenses)) + toCents(cards));
}

/** Sobra prevista: Renda do mês − Saídas do mês. Previsão do mês, não saldo bancário. */
export function forecastSurplus(month: CashflowMonth | undefined, banks: Bank[]): number {
  return fromCents(toCents(monthIncome(month)) - toCents(monthOutflow(month, banks)));
}

/** Dívida em cartões e empréstimos: parcelas ainda não pagas dos cartões ativos. */
export function cardAndLoanDebt(banks: Bank[]): number {
  return fromCents(banks.reduce((sum, bank) => sum + toCents(remainingBankDebt(bank)), 0));
}

/** Dívida com credores: valor combinado menos o que já foi pago. */
/** Parcelas em aberto dos cartões e empréstimos separadas pelo perfil (dívida própria ou investimento parcelado). */
export function cardDebtByProfile(banks: Bank[]): { own: number; investment: number } {
  const cents = banks.reduce((acc, bank) => {
    const value = toCents(remainingBankDebt(bank));
    if (bank.profile === "investimento") acc.investment += value; else acc.own += value;
    return acc;
  }, { own: 0, investment: 0 });
  return { own: fromCents(cents.own), investment: fromCents(cents.investment) };
}

/** Dívida total separada pelo perfil: credores contam como dívida própria. A soma é sempre a Dívida total. */
export function debtByProfile(banks: Bank[], creditors: Creditor[]): { own: number; investment: number } {
  const cards = cardDebtByProfile(banks);
  return { own: fromCents(toCents(cards.own) + toCents(creditorDebt(creditors))), investment: cards.investment };
}

/** Dívida total separada por categoria: cartões de crédito, empréstimos/crédito e credores. A soma é sempre a Dívida total. */
export function debtByCategory(banks: Bank[], creditors: Creditor[]): { cards: number; loans: number; creditors: number } {
  const cents = banks.reduce((acc, bank) => {
    const value = toCents(remainingBankDebt(bank));
    if (bank.category === "emprestimo_credito") acc.loans += value; else acc.cards += value;
    return acc;
  }, { cards: 0, loans: 0 });
  return { cards: fromCents(cents.cards), loans: fromCents(cents.loans), creditors: creditorDebt(creditors) };
}

export function creditorDebt(creditors: Creditor[]): number {
  return fromCents(creditors.reduce((sum, c) => sum + Math.max(0, toCents(c.totalDebt) - toCents(c.amountPaid)), 0));
}

/** Dívida total: cartões e empréstimos + credores. É o único "total" de dívida do app. */
export function totalDebt(banks: Bank[], creditors: Creditor[]): number {
  return fromCents(toCents(cardAndLoanDebt(banks)) + toCents(creditorDebt(creditors)));
}

/** Renda média: média da Renda do mês nos meses que têm alguma entrada. */
export function averageMonthIncome(months: CashflowMonth[]): number {
  const totals = months.map(monthIncome).filter(value => value > 0);
  return totals.length ? fromCents(Math.round(totals.reduce((sum, value) => sum + toCents(value), 0) / totals.length)) : 0;
}

/** Custo médio mensal: média das Saídas do mês nos meses que já têm despesas lançadas.
 * Meses futuros só com parcelas de cartão ficam de fora, para não diluir a média. */
export function averageMonthOutflow(months: CashflowMonth[], banks: Bank[]): number {
  const totals = months.filter(month => month.expenses.some(item => toCents(item.amount) > 0)).map(month => toCents(monthOutflow(month, banks)));
  return totals.length ? fromCents(Math.round(totals.reduce((sum, value) => sum + value, 0) / totals.length)) : 0;
}

/** Nomes e definições curtas, usados em rótulos e dicas. */
export const FINANCE_TERMS = {
  monthIncome: { label: "Renda do mês", hint: "Entradas lançadas no Fluxo para este mês, recebidas ou não." },
  monthOutflow: { label: "Saídas do mês", hint: "Despesas lançadas mais as parcelas de cartão que caem neste mês." },
  forecastSurplus: { label: "Sobra prevista", hint: "Renda do mês menos saídas do mês. É previsão, não saldo no banco." },
  totalDebt: { label: "Dívida total", hint: "Parcelas em aberto de cartões e empréstimos mais o saldo com credores." },
  cardAndLoanDebt: { label: "Em cartões e empréstimos", hint: "Parcelas ainda não pagas dos cartões e empréstimos ativos." },
  cardDebt: { label: "Cartões de crédito", hint: "Parcelas ainda não pagas dos cartões de crédito ativos." },
  loanDebt: { label: "Empréstimos e crédito", hint: "Parcelas ainda não pagas dos empréstimos e linhas de crédito ativos." },
  creditorDebt: { label: "Com credores", hint: "Valor combinado com cada credor menos o que já foi pago." },
  fixedIncome: { label: "Renda fixa cadastrada", hint: "Soma líquida das fontes de renda. Base para planejamento, não o que entra no mês." },
  averageIncome: { label: "Renda média", hint: "Média da renda dos meses com entradas lançadas." },
  ownDebt: { label: "Dívida própria", hint: "Parcelas em aberto dos cartões e empréstimos com perfil de dívida própria, mais o saldo com credores." },
  investmentDebt: { label: "Investimento parcelado", hint: "Parcelas em aberto dos cartões e empréstimos marcados como investimento, como uma mudança ou reforma." },
  pendingBalance: { label: "Saldo das pendências", hint: "O que falta receber menos o que falta pagar neste mês." },
} as const;
