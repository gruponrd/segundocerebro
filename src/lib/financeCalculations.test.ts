import { describe, expect, it } from "vitest";
import type { Bank, Installment } from "@/data/financialData";
import { cardSpendingForMonth, remainingBankDebt, remainingInstallments, unpaidCardSpendingForMonth } from "./financeCalculations";

const plan: Installment = {
  id: "plan", description: "Compra", totalAmount: 1200,
  installmentAmount: 100, currentInstallment: 4, totalInstallments: 12,
  dueDate: "2026-09-10", status: "pendente",
};
const bank: Bank = {
  id: "bank", name: "Banco", color: "", glowClass: "", limitTotal: 2000,
  limitUsed: 0, debtFinal: 0, status: "pendente", installments: [plan],
};

describe("cálculos de parcelas", () => {
  it("conta cada fatura registrada uma vez e exclui as pagas", () => {
    expect(remainingInstallments(plan)).toBe(9);
    expect(remainingBankDebt(bank)).toBe(100);
    expect(remainingBankDebt({ ...bank, installments: [{ ...plan, status: "pago" }] })).toBe(0);
    expect(remainingBankDebt({ ...bank, status: "cancelado" })).toBe(0);
  });

  it("atribui o dia 11 ao mês anterior e o dia 12 ao próprio mês, inclusive na virada do ano", () => {
    const paid = { ...plan, id: "paid", dueDate: "2026-12-20", status: "pago" as const };
    const closing = { ...plan, id: "closing", dueDate: "2027-01-11" };
    const next = { ...plan, id: "next", dueDate: "2027-01-12", installmentAmount: 200 };
    const banks = [{ ...bank, installments: [paid, closing, next, { ...plan, dueDate: "2027-02-30" }] }];
    const original = structuredClone(banks);
    expect(cardSpendingForMonth(banks, 12, 2026)).toBe(200);
    expect(unpaidCardSpendingForMonth(banks, 12, 2026)).toBe(100);
    expect(cardSpendingForMonth(banks, 1, 2027)).toBe(200);
    expect(cardSpendingForMonth(banks, 2, 2027)).toBe(0);
    expect(banks).toEqual(original);
  });

  it("trata registros antigos 0/0 como uma cobrança avulsa", () => {
    const singleBill = { ...plan, currentInstallment: 0, totalInstallments: 0 };
    expect(remainingInstallments(singleBill)).toBe(1);
    expect(remainingBankDebt({ ...bank, installments: [singleBill] })).toBe(100);
    expect(cardSpendingForMonth([{ ...bank, installments: [singleBill] }], 8, 2026)).toBe(100);
    expect(cardSpendingForMonth([{ ...bank, installments: [singleBill] }], 9, 2026)).toBe(0);
  });
});
