import { describe, expect, it } from "vitest";
import type { Bank, CashflowMonth, Creditor } from "@/data/financialData";
import { averageMonthIncome, averageMonthOutflow, cardAndLoanDebt, cardDebtByProfile, creditorDebt, debtByCategory, debtByProfile, forecastSurplus, monthIncome, monthOutflow, totalDebt } from "./financeCalculations";

const december: CashflowMonth = {
  month: "Dezembro", year: 2026,
  incomes: [{ label: "Salário", amount: 3000.1, paid: true }, { label: "Extra", amount: 500, paid: false }],
  expenses: [{ label: "Aluguel", amount: 1200, paid: false }],
};
const bank = (status: Bank["status"]): Bank => ({
  id: status, name: status, color: "", glowClass: "", limitTotal: 5000, limitUsed: 0, debtFinal: 0, status,
  installments: [
    // Dia 11 de janeiro conta no mês de dezembro (regra do dia 11).
    { id: "a", description: "Compra", totalAmount: 600, installmentAmount: 200, currentInstallment: 1, totalInstallments: 3, dueDate: "2027-01-11", status: "pendente" },
    { id: "b", description: "Antiga", totalAmount: 100, installmentAmount: 100, currentInstallment: 1, totalInstallments: 1, dueDate: "2026-10-20", status: "pago" },
  ],
});
const creditors: Creditor[] = [{ id: "c", name: "Pessoa", totalDebt: 1000, amountPaid: 250 }, { id: "d", name: "Quitado", totalDebt: 100, amountPaid: 150 }];

describe("definições únicas de renda, sobra e dívida", () => {
  it("renda do mês soma entradas recebidas e a receber", () => {
    expect(monthIncome(december)).toBe(3500.1);
    expect(monthIncome(undefined)).toBe(0);
  });
  it("saídas do mês incluem parcelas pela regra do dia 11 e ignoram cartões cancelados", () => {
    expect(monthOutflow(december, [bank("pendente"), bank("cancelado")])).toBe(1400);
  });
  it("sobra prevista é renda menos saídas, em centavos", () => {
    expect(forecastSurplus(december, [bank("pendente")])).toBe(2100.1);
  });
  it("dívida total soma cartões em aberto e credores sem saldo negativo", () => {
    const banks = [bank("pendente"), bank("cancelado")];
    expect(cardAndLoanDebt(banks)).toBe(200);
    expect(creditorDebt(creditors)).toBe(750);
    expect(totalDebt(banks, creditors)).toBe(950);
  });
  it("perfil separa dívida própria de investimento parcelado e a soma é a dívida total", () => {
    const own = bank("pendente");
    const move: Bank = { ...bank("pendente"), id: "mudanca", profile: "investimento" };
    const banks = [own, move, { ...bank("cancelado"), profile: "investimento" as const }];
    expect(cardDebtByProfile(banks)).toEqual({ own: 200, investment: 200 });
    const split = debtByProfile(banks, creditors);
    expect(split).toEqual({ own: 950, investment: 200 });
    expect(split.own + split.investment).toBe(totalDebt(banks, creditors));
  });
  it("dívida por categoria separa cartões, empréstimos e credores e soma a dívida total", () => {
    const loan: Bank = { ...bank("pendente"), id: "emprestimo", category: "emprestimo_credito" };
    const banks = [bank("pendente"), loan, { ...bank("cancelado"), category: "emprestimo_credito" as const }];
    const parts = debtByCategory(banks, creditors);
    expect(parts).toEqual({ cards: 200, loans: 200, creditors: creditorDebt(creditors) });
    expect(parts.cards + parts.loans + parts.creditors).toBe(totalDebt(banks, creditors));
  });
  it("renda média considera apenas meses com entradas", () => {
    expect(averageMonthIncome([december, { ...december, incomes: [] }, { ...december, incomes: [{ label: "x", amount: 1000 }] }])).toBe(2250.05);
  });
});

describe("custo médio mensal", () => {
  it("usa só os meses com despesas lançadas, somando as parcelas de cartão do mês", () => {
    const empty: CashflowMonth = { month: "Janeiro", year: 2027, incomes: [], expenses: [] };
    const november: CashflowMonth = { month: "Novembro", year: 2026, incomes: [], expenses: [{ label: "Aluguel", amount: 1000, paid: true }] };
    expect(averageMonthOutflow([november, december, empty], [])).toBe(1100);
    expect(averageMonthOutflow([empty], [])).toBe(0);
  });
});
