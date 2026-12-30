import { describe, expect, it } from "vitest";
import { careerPeriodLabel, careerProjection, DEFAULT_CAREER_PLAN, fixedCostGroups, fixedCostsByMonth, normalizeCareerPlan } from "./careerTransition";
import type { Bank, CashflowMonth } from "@/data/financialData";
const start = 2026 * 12 + 11;
/* Sem seguro informado: a saída precisa aguentar 4 meses sem ficar negativa. */
const plan = { ...DEFAULT_CAREER_PLAN, savings: 2000, currentIncome: 5000, monthlyExpenses: 2000 };
const bank: Bank = { id: "b", name: "Banco", color: "", glowClass: "", limitTotal: 0, limitUsed: 0, debtFinal: 0, status: "pendente", installments: [{ id: "p", description: "Parcela", totalAmount: 1000, installmentAmount: 1000, currentInstallment: 1, totalInstallments: 1, dueDate: "2027-02-12", status: "pendente" }] };
const insured = { ...plan, savings: 0, currentIncome: 3000, insuranceAmount: 2000, insuranceInstallments: 4, insuranceDelay: 1 };

describe("projeção de mudança de trabalho", () => {
  it("conta o mês atual como mês de trabalho e procura o primeiro mês que aguenta 4 meses sem renda", () => {
    const before = structuredClone(bank);
    const result = careerProjection(plan, [bank], [], false, start);
    /* Dezembro: 2.000 + 3.000 = 5.000. Saindo em janeiro: 5.000 − 8.000 de custos − 1.000 de parcela fica negativo.
       Cada mês a mais trabalhando guarda 3.000 (menos a parcela de fevereiro). */
    expect(result.coveredMonths).toBe(4);
    expect(result.first).toMatchObject({ period: start + 3, starting: 10000, lowest: 2000, lowestPeriod: start + 6 });
    expect(result.first?.timeline).toHaveLength(4);
    expect(result.first?.timeline[0]).toEqual({ period: start + 3, insurance: 0, extra: 0, expenses: 2000, installments: 0, cost: 2000, balance: 8000, balanceWithoutInsurance: 8000 });
    expect(result.upcoming.slice(0, 3).map(month => month.amount)).toEqual([0, 0, 1000]);
    expect(result.upcoming[0]).toEqual({ period: start, amount: 0, expenses: 2000 });
    expect(result.fixedFromFlow).toBe(false);
    expect(result.closest).toBeNull();
    expect(careerPeriodLabel(start + 1)).toBe("janeiro de 2027");
    expect(bank).toEqual(before);
  });

  it("com seguro, a saída precisa fechar sem negativo até a última parcela do benefício", () => {
    const result = careerProjection(insured, [], [], true, start);
    /* Sobra 1.000 por mês trabalhando. Saída: 1º mês sem renda, depois 4 parcelas de 2.000 contra 2.000 de custos.
       Saindo em janeiro (1.000 guardados) o primeiro mês fica negativo; em fevereiro (2.000) fecha zerado. */
    expect(result.insured).toBe(true);
    expect(result.coveredMonths).toBe(5);
    expect(result.first).toMatchObject({ period: start + 2, starting: 2000, lowest: 0 });
    expect(result.first?.timeline.map(month => month.insurance)).toEqual([0, 2000, 2000, 2000, 2000]);
  });

  it("aceita zerar, mas não ficar negativo", () => {
    const zero = careerProjection({ ...insured, savings: 1000 }, [], [], true, start);
    expect(zero.first).toMatchObject({ period: start + 1, starting: 2000, lowest: 0 });
    expect(zero.first?.timeline.map(month => month.balance)).toEqual([0, 0, 0, 0, 0]);
    const short = careerProjection({ ...insured, savings: 999 }, [], [], true, start);
    expect(short.first?.period).toBe(start + 2);
  });

  it("sem seguro na comparação, a mesma saída precisa de mais dinheiro guardado", () => {
    const withInsurance = careerProjection({ ...insured, savings: 1000 }, [], [], true, start);
    const without = careerProjection({ ...insured, savings: 1000 }, [], [], false, start);
    expect(without.coveredMonths).toBe(4);
    expect(without.first!.period).toBeGreaterThan(withInsurance.first!.period);
  });

  it("não promete data quando os custos nunca cabem e diz quanto falta", () => {
    const result = careerProjection({ ...plan, savings: 0, currentIncome: 2000 }, [], [], false, start);
    expect(result.first).toBeNull();
    /* Trabalhando não sobra nada; saindo, 4 meses de 2.000 sem renda. */
    expect(result.closest).toMatchObject({ period: start + 1, lowest: -8000, lowestPeriod: start + 4, shortfall: 8000 });
  });

  it("faltar dinheiro antes da saída vira aviso, mas não bloqueia os meses seguintes", () => {
    const loan = { ...bank, installments: [{ ...bank.installments[0], installmentAmount: 9000, dueDate: "2027-01-12" }] };
    const result = careerProjection({ ...plan, savings: 0, severance: 0 }, [loan], [], false, start);
    expect(result.employedShortfall).toEqual({ period: start + 1, balance: -3000 });
    expect(result.first?.period).toBe(start + 6);
  });

  it("parcelas atrasadas entram no mês atual e datas desconhecidas impedem a resposta", () => {
    const late = { ...bank, installments: [{ ...bank.installments[0], dueDate: "2026-12-04" }] };
    expect(careerProjection(plan, [late], [], false, start)).toMatchObject({ overdue: 1000, first: { period: start + 3, starting: 10000 } });
    const unknown = { ...bank, installments: [{ ...bank.installments[0], dueDate: "sem data" }] };
    expect(careerProjection(plan, [unknown], [], false, start)).toMatchObject({ unknown: 1, first: null });
  });

  it("o seguro é descontado do custo só nos meses com parcela, e a visão sem ele fica ao lado", () => {
    /* Custo de 2.000 por mês e 1.000 de parcela em fevereiro; seguro de 2.000 de fevereiro a maio. */
    const january = careerProjection({ ...insured, savings: 5000 }, [bank], [], true, start).options[0];
    expect(january).toMatchObject({ period: start + 1, starting: 6000 });
    expect(january.timeline.map(month => month.insurance)).toEqual([0, 2000, 2000, 2000, 2000]);
    expect(january.timeline.map(month => month.cost - month.insurance)).toEqual([2000, 1000, 0, 0, 0]);
    expect(january.timeline.map(month => month.balance)).toEqual([4000, 3000, 3000, 3000, 3000]);
    expect(january.timeline.map(month => month.balanceWithoutInsurance)).toEqual([4000, 1000, -1000, -3000, -5000]);
    /* Com a primeira parcela já no mês da saída, janeiro também é coberto. */
    const early = careerProjection({ ...insured, savings: 5000, insuranceDelay: 0 }, [bank], [], true, start).options[0];
    expect(early.timeline.map(month => month.cost - month.insurance)).toEqual([0, 1000, 0, 0]);
  });

  it("não usa a rescisão para pagar custos: ela não muda a data nem o saldo", () => {
    const without = careerProjection({ ...insured, severance: 0 }, [bank], [], true, start);
    const withSeverance = careerProjection({ ...insured, severance: 12000 }, [bank], [], true, start);
    expect(withSeverance).toEqual(without);
    const { severance: _unused, ...oldPlan } = { ...plan, severance: 3000 };
    expect(normalizeCareerPlan(oldPlan)).toMatchObject({ savings: 2000, severance: 0 });
  });

  it("diz quanto extra por mês falta em cada saída, e esse extra faz a saída fechar", () => {
    const tight = { ...insured, insuranceAmount: 1500 };
    const result = careerProjection(tight, [bank], [], true, start);
    expect(result.options).toHaveLength(8);
    expect(result.options.map(option => option.period)).toEqual(Array.from({ length: 8 }, (_, index) => start + 1 + index));
    /* Saindo em janeiro com 1.000: −1.000 no 1º mês; em fevereiro entram 1.500 e saem 3.000: −2.500; depois −500 por mês. */
    const january = result.options[0];
    expect(january.timeline.map(month => month.balance)).toEqual([-1000, -2500, -3000, -3500, -4000]);
    expect(january.extraNeeded).toBe(1250);
    const enough = careerProjection({ ...tight, extraIncome: 1250 }, [bank], [], true, start);
    expect(enough.first).toMatchObject({ period: start + 1, lowest: 0, extraNeeded: 0 });
    expect(enough.first?.timeline.every(month => month.extra === 1250)).toBe(true);
    expect(careerProjection({ ...tight, extraIncome: 1249 }, [bank], [], true, start).options[0].extraNeeded).toBe(1);
  });

  it("o custo de cada mês é custo fixo mais Cartões, igual trabalhando ou depois da saída", () => {
    const result = careerProjection(insured, [bank], [], true, start);
    for (const option of result.options) for (const month of option.timeline) {
      const planned = result.upcoming.find(item => item.period === month.period);
      if (planned) expect(month.cost).toBe(planned.expenses + planned.amount);
    }
  });

  it("a nova atividade guardada em planos antigos não entra na conta, e o extra só é guardado quando existe", () => {
    expect(careerProjection({ ...insured, newIncome: 6000, newIncomeDelay: 0 }, [bank], [], true, start)).toEqual(careerProjection(insured, [bank], [], true, start));
    expect(normalizeCareerPlan(plan)).not.toHaveProperty("extraIncome");
    expect(normalizeCareerPlan({ ...plan, extraIncome: 0 })).not.toHaveProperty("extraIncome");
    expect(normalizeCareerPlan({ ...plan, extraIncome: 350.5 }).extraIncome).toBe(350.5);
  });

  const month = (name: string, year: number, expenses: CashflowMonth["expenses"]): CashflowMonth => ({ month: name, year, incomes: [], expenses });

  it("o custo fixo de cada mês é o total de Saídas diretas dele: um gasto pontual não se repete nos outros", () => {
    const usual = [{ label: "Luz", amount: 190 }, { label: "Internet", amount: 115 }, { label: "Curso", amount: 260 }];
    const months = [
      month("Novembro", 2026, [{ label: "Antigo", amount: 99999 }]),
      /* Dezembro, o mês atual: 1.565 lançados, 190 já pagos. */
      month("Dezembro", 2026, [{ ...usual[0], paid: true }, usual[1], usual[2], { label: "Consumos", amount: 1000 }]),
      month("Janeiro", 2027, usual),
      month("Fevereiro", 2027, [...usual, { label: "Matrícula", amount: 80 }]),
    ];
    const result = careerProjection(plan, [bank], months, false, start);
    expect(result.fixedFromFlow).toBe(true);
    expect(result.thisMonth).toEqual({ expenses: 1375, installments: 0, surplus: 3625 });
    /* Março em diante ainda não tem lançamentos: repete fevereiro. */
    expect(result.upcoming.slice(0, 5).map(item => item.expenses)).toEqual([1375, 565, 645, 645, 645]);
    expect(result.upcoming[2]).toEqual({ period: start + 2, amount: 1000, expenses: 645 });
    /* Dezembro fecha com 2.000 + 3.625 = 5.625; saindo em janeiro: 565, 645 + 1.000, 645, 645. */
    expect(result.first).toMatchObject({ period: start + 1, starting: 5625 });
    expect(result.first?.timeline.map(item => item.balance)).toEqual([5060, 3415, 2770, 2125]);
    expect(fixedCostGroups(months, start).map(({ from, to, costs }) => [from - start, to - start, costs.total, costs.open])).toEqual([[0, 0, 1565, 1375], [1, 1, 565, 565], [2, 11, 645, 645]]);
  });

  it("um mês sem Saídas diretas repete o último anterior que tem; sem nenhuma, vale o valor do plano", () => {
    const only = (amount: number, paid = false) => [{ label: "Conta", amount, paid }];
    const fixedIn = fixedCostsByMonth([month("Março", 2027, only(900)), month("Janeiro", 2027, []), month("Novembro", 2026, only(600, true))]);
    /* Já pago em novembro, mas em dezembro a conta vem de novo. */
    expect(fixedIn?.(start)).toMatchObject({ source: start - 1, total: 600, open: 600 });
    expect(fixedIn?.(start + 1).total).toBe(600);
    expect(fixedIn?.(start + 3).total).toBe(900);
    expect(fixedIn?.(start + 9).total).toBe(900);
    expect(fixedCostsByMonth([month("Março", 2027, only(900))])?.(start)).toMatchObject({ source: start + 3, total: 900 });
    expect(fixedCostsByMonth([month("Janeiro", 2027, [])])).toBeNull();
    expect(fixedCostGroups([], start)).toEqual([]);
  });
});
