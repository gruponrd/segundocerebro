import type { Bank, BankCategory, BankProfile } from "@/data/financialData";

export function bankCategoryLabel(category?: BankCategory) {
  return category === "emprestimo_credito" ? "Empréstimo/Crédito" : "Cartão de crédito";
}

export const isInvestmentBank = (bank: Pick<Bank, "profile">) => bank.profile === "investimento";

export function bankProfileLabel(profile?: BankProfile) {
  return profile === "investimento" ? "Investimento parcelado" : "Dívida própria";
}
