import { describe, expect, it } from "vitest";
import type { CashflowMonth, Creditor, Goal } from "@/data/financialData";
import { buildAdvisorPlan, isReserveGoal, periodLabel } from "./advisor";

/* 6 de dezembro de 2026, meio-dia em São Paulo. */
const now = new Date("2026-12-06T15:00:00Z");
const DEC = 2026 * 12 + 11;
const month = (name: string, year: number, income: number, expense: number): CashflowMonth => ({
  month: name, year,
  incomes: income ? [{ label: "Salário", amount: income, paid: true }] : [],
  expenses: expense ? [{ label: "Contas", amount: expense, paid: true }] : [],
});
const months = [month("Dezembro", 2026, 6000, 3000)];
const goal = (id: string, title: string, target: number, saved: number, extra: Partial<Goal> = {}): Goal => ({ id, title, targetAmount: target, savedAmount: saved, image: "", color: "", ...extra });
const reserve = goal("r", "Reserva de emergência", 9000, 3000);
const plan = (goals: Goal[], creditors: Creditor[] = []) => buildAdvisorPlan({ months, banks: [], creditors, goals, monthIndex: 0, now })!;

describe("Consultor", () => {
  it("a sobra livre é a sobra prevista menos o que já foi guardado no mês, sem margem", () => {
    const result = plan([reserve, goal("m", "Mudança", 6000, 400, { contributions: [{ period: DEC, amount: 400 }] })]);
    expect(result.surplus).toBe(3000);
    expect(result.alreadySetAside).toBe(400);
    expect(result.free).toBe(2600);
  });

  it("mantém o prazo de um objetivo prioritário antes de abater dívida cara", () => {
    const result = plan([reserve, goal("m", "Mudança", 6000, 0, { deadline: DEC + 3, priority: "alta" })], [{ id: "c", name: "Cartão rotativo", totalDebt: 2000, amountPaid: 0, interestRate: 3 }]);
    expect(result.allocations.map(item => [item.name, item.amount, item.step])).toEqual([
      ["Mudança", 1500, "prazo"],
      ["Cartão rotativo", 1500, "divida-cara"],
    ]);
    expect(result.unallocated).toBe(0);
    const outlook = result.outlooks.find(item => item.goal.id === "m")!;
    expect(outlook.requiredMonthly).toBe(1500);
    expect(outlook.status).toBe("no-prazo");
  });

  it("juros de 5% ao mês ou mais vêm antes da reserva mínima, com a economia mensal no motivo", () => {
    const result = plan([goal("c", "CNH", 1600, 0)], [{ id: "a", name: "Alemão", totalDebt: 2600, amountPaid: 0, interestRate: 10 }]);
    expect(result.allocations[0]).toMatchObject({ name: "Alemão", amount: 2600, step: "juros-altos" });
    expect(result.allocations[1]).toMatchObject({ kind: "new-reserve", amount: 400, step: "reserva-minima" });
    expect(result.allocations[0].reason).toMatch(/R\$\s10,00 por mês/);
    expect(result.debts[0].finishPeriod).toBe(DEC);
  });

  it("dívida vencida entra antes de tudo", () => {
    const result = plan([reserve], [{ id: "v", name: "Empréstimo", totalDebt: 800, amountPaid: 0, interestRate: 2, dueDate: "2026-12-01" }]);
    expect(result.allocations[0]).toMatchObject({ name: "Empréstimo", amount: 800, step: "atrasada" });
  });

  it("sem reserva, o primeiro mês de gastos vai para uma reserva nova", () => {
    const result = plan([goal("v", "Veículo", 40000, 0, { priority: "baixa" })]);
    expect(result.allocations[0]).toMatchObject({ kind: "new-reserve", amount: 3000, step: "reserva-minima" });
    expect(result.alerts.some(item => item.id === "sem-reserva")).toBe(true);
    expect(result.tags).toContain("reserva");
    expect(result.tags).toContain("consumo");
  });

  it("o que já foi guardado no mês conta para a parcela do prazo", () => {
    const result = plan([reserve, goal("m", "Mudança", 6000, 1000, { deadline: DEC + 3, priority: "alta", contributions: [{ period: DEC, amount: 1000 }] })]);
    const mudanca = result.allocations.find(item => item.targetId === "m")!;
    /* Parcela de 1.500: 1.000 já guardados, faltam 500 pelo prazo; o restante completa a reserva. */
    expect(result.free).toBe(2000);
    expect(mudanca.amount).toBe(500);
    expect(result.allocations.find(item => item.targetId === "r")).toMatchObject({ amount: 1500, step: "reserva-completa" });
    expect(result.outlooks.find(item => item.goal.id === "m")!.alreadyThisMonth).toBe(1000);
  });

  it("avisa quando um prazo não cabe e diz quando o objetivo fica pronto", () => {
    const result = plan([reserve, goal("m", "Mudança", 10000, 0, { deadline: DEC + 1, priority: "alta" })]);
    const outlook = result.outlooks.find(item => item.goal.id === "m")!;
    expect(outlook.status).toBe("atrasado");
    expect(outlook.finishPeriod).toBe(DEC + 3);
    expect(outlook.delayMonths).toBe(2);
    expect(result.alerts.find(item => item.id === "atraso-m")!.text).toContain("março de 2027");
  });

  it("mês negativo não recomenda guardar", () => {
    const result = buildAdvisorPlan({ months: [month("Dezembro", 2026, 2000, 3000)], banks: [], creditors: [], goals: [reserve], monthIndex: 0, now })!;
    expect(result.free).toBe(0);
    expect(result.allocations).toEqual([]);
    expect(result.tags[0]).toBe("aperto");
  });

  describe("modo Dabasir", () => {
    const dabasir = (goals: Goal[], creditors: Creditor[] = []) => buildAdvisorPlan({ months, banks: [], creditors, goals, monthIndex: 0, mode: "dabasir", now })!;
    const debts: Creditor[] = [
      { id: "a", name: "Alemão", totalDebt: 2600, amountPaid: 0, interestRate: 10 },
      { id: "c", name: "Cartão", totalDebt: 1000, amountPaid: 0, interestRate: 3 },
    ];

    it("guarda o décimo, dá dois décimos aos credores em proporção e guarda o que passar disso", () => {
      const result = dabasir([reserve], debts);
      expect(result.mode).toBe("dabasir");
      expect(result.allocations.map(item => [item.name, item.amount, item.step])).toEqual([
        ["Reserva de emergência", 600, "decimo"],
        ["Alemão", 866.67, "credores"],
        ["Cartão", 333.33, "credores"],
        ["Reserva de emergência", 1200, "guardar-mais"],
      ]);
      expect(result.unallocated).toBe(0);
      expect(result.allocations[2].reason).toContain("28% das suas dívidas");
      expect(result.alerts.some(item => item.id === "sete-decimos")).toBe(false);
    });

    it("o que já foi guardado no mês conta para o décimo", () => {
      const result = dabasir([reserve, goal("m", "Mudança", 6000, 400, { contributions: [{ period: DEC, amount: 400 }] })], debts);
      expect(result.free).toBe(2600);
      expect(result.allocations[0]).toMatchObject({ targetId: "r", amount: 200, step: "decimo" });
      expect(result.allocations.filter(item => item.step === "credores").reduce((sum, item) => sum + item.amount, 0)).toBeCloseTo(1200, 2);
    });

    it("dívida menor que os dois décimos é quitada e o resto fica guardado", () => {
      const result = dabasir([reserve], [{ id: "p", name: "Parcela pequena", totalDebt: 500, amountPaid: 0, interestRate: 2 }]);
      expect(result.allocations.map(item => [item.name, item.amount, item.step])).toEqual([
        ["Reserva de emergência", 600, "decimo"],
        ["Parcela pequena", 500, "credores"],
        ["Reserva de emergência", 1900, "guardar-mais"],
      ]);
      expect(result.debts[0].finishPeriod).toBe(DEC);
    });

    it("sobra menor que o décimo vai toda para guardar e avisa que a vida passou dos sete décimos", () => {
      const result = buildAdvisorPlan({ months: [month("Dezembro", 2026, 6000, 5700)], banks: [], creditors: debts, goals: [reserve], monthIndex: 0, mode: "dabasir", now })!;
      expect(result.allocations).toEqual([expect.objectContaining({ targetId: "r", amount: 300, step: "decimo" })]);
      expect(result.alerts.find(item => item.id === "sete-decimos")!.text).toContain("R$\u00a01.500,00 a menos");
    });
  });

  it("reconhece a reserva pelo nome e formata meses", () => {
    expect(isReserveGoal({ title: "Colchão de segurança" })).toBe(true);
    expect(isReserveGoal({ title: "Mudança" })).toBe(false);
    expect(periodLabel(DEC + 3)).toBe("março de 2027");
    expect(periodLabel(DEC + 3, "short")).toBe("mar/2027");
  });
});

describe("Ensinamentos", () => {
  it("o ensinamento do dia vem do assunto principal e o botão passa por todos", async () => {
    const { LESSONS, lessonPool, pickLesson } = await import("./advisorWisdom");
    for (let day = 0; day < 10; day++) expect(pickLesson(["divida", "geral"], day).tags).toContain("divida");
    const seen = new Set(Array.from({ length: LESSONS.length }, (_, shift) => pickLesson(["consumo"], 3, shift).id));
    expect(seen.size).toBe(LESSONS.length);
    expect(lessonPool(["reserva"]).length).toBe(LESSONS.length);
  });
});
