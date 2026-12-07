import { describe, expect, it } from "vitest";
import { assessLoan, type LendingInput } from "./lending";

const base: LendingInput = {
  amount: 1000, collateral: "nenhuma", borrowerIncome: "fixa", purpose: "oficio",
  income: 5600, reserveSaved: 6000, reserveMinimum: 3000, monthlyCost: 3000, openDebt: 0,
};

describe("Antes de emprestar", () => {
  it("quem tem renda e vai produzir com o que sabe: Mathon emprestaria", () => {
    const result = assessLoan({ ...base, termMonths: 4 })!;
    expect(result.category).toBe("trabalho");
    expect(result.verdict).toBe("seguro");
    expect(result.installment).toBe(250);
    expect(result.totalBack).toBe(1000);
    expect(result.interest).toBe(0);
    expect(result.tenths).toBeCloseTo(1000 / 560, 5);
    expect(result.reserveAfter).toBe(5000);
    expect(result.points.find(item => item.id === "reserva")!.tone).toBe("ok");
  });

  it("sem garantia, sem renda e para gastar: é o empréstimo que se perde", () => {
    const result = assessLoan({ ...base, borrowerIncome: "nenhuma", purpose: "consumo" })!;
    expect(result.category).toBe("esperanca");
    expect(result.verdict).toBe("arriscado");
    expect(result.headline).toBe("Mathon não emprestaria");
  });

  it("um bem que vale mais que a dívida torna o empréstimo seguro; um bem menor não", () => {
    expect(assessLoan({ ...base, borrowerIncome: "nenhuma", collateral: "bem", collateralValue: 1500 })!.category).toBe("garantia");
    const partial = assessLoan({ ...base, borrowerIncome: "nenhuma", collateral: "bem", collateralValue: 400 })!;
    expect(partial.category).toBe("esperanca");
    expect(partial.points.find(item => item.id === "garantia-parcial")!.text).toContain("40%");
  });

  it("negócio que a pessoa não conhece, suas dívidas e a reserva baixa pesam contra", () => {
    const result = assessLoan({ ...base, amount: 4000, purpose: "novo", openDebt: 2600 })!;
    expect(result.points.map(item => item.id)).toEqual(["trabalho", "novo", "suas-dividas", "reserva"]);
    expect(result.points.find(item => item.id === "reserva")!.tone).toBe("risco");
    expect(result.verdict).toBe("arriscado");
    expect(result.headline).toBe("Agora não é a hora");
    expect(result.summary).toContain("quite as suas dívidas primeiro e não deixe a reserva abaixo de um mês de gastos.");
  });

  it("garantia boa com reserva baixa: o empréstimo é bom, o momento não", () => {
    const result = assessLoan({ ...base, amount: 4000, borrowerIncome: "nenhuma", purpose: "consumo", collateral: "bem", collateralValue: 5000 })!;
    expect(result.verdict).toBe("cuidado");
    expect(result.summary).toMatch(/^O empréstimo em si é bom/);
  });

  it("juros compostos na parcela e aviso de ganho alto demais", () => {
    const result = assessLoan({ ...base, termMonths: 2, monthlyRate: 10 })!;
    expect(result.installment).toBe(576.2);
    expect(result.totalBack).toBe(1152.4);
    expect(result.interest).toBeCloseTo(152.4, 2);
    expect(result.points.some(item => item.id === "juros-altos")).toBe(true);
    expect(result.verdict).toBe("cuidado");
  });

  it("sem valor não avalia", () => {
    expect(assessLoan({ ...base, amount: 0 })).toBeNull();
  });
});
