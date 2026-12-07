/*
 * Antes de emprestar: avalia um empréstimo que a pessoa pensa em fazer a alguém, com os critérios
 * de Mathon, o agiota de O Homem Mais Rico da Babilônia, e as leis do ouro. Tudo em centavos, no aparelho.
 *
 * Mathon guardava uma lembrança de cada empréstimo numa caixa e os separava em três tipos:
 *  - garantidos por um bem que vale mais que a dívida: os mais seguros;
 *  - feitos a quem tem trabalho e renda para pagar: costumam voltar;
 *  - feitos só com base na esperança, sem bem e sem renda certa: os que se perdem.
 * Além disso pesam para que serve o dinheiro (produzir com o que a pessoa conhece, aventurar-se
 * num negócio que não conhece ou gastar), juros altos demais, as suas próprias dívidas e a sua reserva.
 */

export type LoanCollateral = "nenhuma" | "bem";
export type BorrowerIncome = "fixa" | "incerta" | "nenhuma";
export type LoanPurpose = "oficio" | "novo" | "consumo";
export type LoanCategory = "garantia" | "trabalho" | "esperanca";
export type LendingVerdict = "seguro" | "cuidado" | "arriscado";

export interface LendingInput {
  amount: number;
  collateral: LoanCollateral;
  collateralValue?: number;
  borrowerIncome: BorrowerIncome;
  purpose: LoanPurpose;
  termMonths?: number;
  /** Juros combinados, em % ao mês. */
  monthlyRate?: number;
  /** Sua renda do mês, para medir o valor em décimos. */
  income: number;
  reserveSaved: number;
  reserveMinimum: number;
  monthlyCost: number;
  /** O que você ainda deve aos seus credores. */
  openDebt: number;
  /** Valor da sua hora de trabalho, se informado. */
  hourly?: number;
}

export interface LendingPoint { id: string; tone: "ok" | "aviso" | "risco"; title: string; text: string }

export interface LendingAssessment {
  verdict: LendingVerdict;
  category: LoanCategory;
  headline: string;
  summary: string;
  points: LendingPoint[];
  /** Parcela mensal e total a receber, quando há prazo. */
  installment: number | null;
  totalBack: number | null;
  interest: number | null;
  /** Quantos décimos da sua renda o valor representa. */
  tenths: number | null;
  hours: number | null;
  reserveAfter: number | null;
  reserveMonthsAfter: number | null;
}

/** Juros a partir dos quais o ganho prometido é alto demais (quinta lei do ouro). */
export const HIGH_LENDING_RATE = 5;

const cents = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : 0;
const reais = (value: number) => value / 100;
const moneyText = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function assessLoan(input: LendingInput): LendingAssessment | null {
  const amount = cents(input.amount);
  if (amount <= 0) return null;
  const collateralValue = input.collateral === "bem" ? Math.max(0, cents(input.collateralValue)) : 0;
  const covered = input.collateral === "bem" && collateralValue >= amount;
  const category: LoanCategory = covered ? "garantia" : input.borrowerIncome === "fixa" ? "trabalho" : "esperanca";
  const points: LendingPoint[] = [];
  /* Risco do empréstimo em si (Mathon) e o seu momento (Dabasir, leis do ouro), pesados separados. */
  let risk = 0;
  const moment: string[] = [];

  if (category === "garantia") {
    points.push({ id: "garantia", tone: "ok", title: "Tem garantia", text: "Na caixa de Mathon, os empréstimos mais seguros eram os garantidos por um bem que vale mais que a dívida: se a pessoa não pagar, o bem cobre o valor. Combine por escrito o que acontece com ele." });
  } else {
    if (input.collateral === "bem" && collateralValue > 0) points.push({ id: "garantia-parcial", tone: "aviso", title: "A garantia não cobre tudo", text: `O bem vale ${moneyText(reais(collateralValue))}, ${Math.round(collateralValue / amount * 100)}% do valor. O resto depende de a pessoa pagar.` });
    if (category === "trabalho") {
      risk += 1;
      points.push({ id: "trabalho", tone: "ok", title: "Paga com o trabalho", text: "Mathon também emprestava a quem tem trabalho e renda certa: esses costumam pagar, desde que a parcela caiba no que ganham." });
    } else {
      risk += 3;
      points.push({ id: "esperanca", tone: "risco", title: "Só com esperança", text: `Sem garantia e ${input.borrowerIncome === "incerta" ? "com renda incerta" : "sem renda"}, o pagamento depende só da esperança e da amizade. Na caixa de Mathon, eram esses os empréstimos que se perdiam.` });
    }
  }

  if (input.purpose === "oficio") {
    points.push({ id: "oficio", tone: "ok", title: "Dinheiro que produz", text: "É para ganhar com algo que a pessoa já sabe fazer. Mathon preferia esses empréstimos: o próprio dinheiro gera o pagamento." });
  } else if (input.purpose === "novo") {
    risk += 2;
    points.push({ id: "novo", tone: "risco", title: "Negócio que a pessoa não conhece", text: "Arkad perdeu suas primeiras economias ao confiá-las a um fabricante de tijolos que foi comprar joias. É a quarta lei do ouro: o ouro foge de quem o põe num negócio que não conhece." });
  } else {
    risk += 1;
    points.push({ id: "consumo", tone: "aviso", title: "Dinheiro para gastar", text: "Gasto não gera nada que pague a dívida: a devolução sai só da renda da pessoa. Foi gastando mais do que ganhava que Dabasir se endividou." });
  }

  const rate = typeof input.monthlyRate === "number" && Number.isFinite(input.monthlyRate) && input.monthlyRate > 0 ? input.monthlyRate : 0;
  if (rate >= HIGH_LENDING_RATE) {
    risk += 1;
    points.push({ id: "juros-altos", tone: "aviso", title: "Juros altos demais", text: `Quem aceita pagar ${rate.toLocaleString("pt-BR")}% ao mês costuma estar sem saída. A quinta lei do ouro: desconfie de ganhos altos demais, eles vêm junto com o risco de perder tudo.` });
  }

  const openDebt = Math.max(0, cents(input.openDebt));
  if (openDebt > 0) {
    moment.push("quite as suas dívidas primeiro");
    points.push({ id: "suas-dividas", tone: "aviso", title: `Você ainda deve ${moneyText(reais(openDebt))}`, text: "Dabasir pagou os credores antes de qualquer outra coisa. Emprestar enquanto você deve é arriscar o dinheiro que iria para os seus credores." });
  }

  const reserveSaved = Math.max(0, cents(input.reserveSaved));
  const reserveMin = Math.max(0, cents(input.reserveMinimum));
  const monthlyCost = Math.max(0, cents(input.monthlyCost));
  let reserveAfter: number | null = null;
  if (reserveMin > 0) {
    reserveAfter = reserveSaved - amount;
    if (reserveAfter < 0) {
      moment.push("não empreste mais do que a reserva aguenta");
      points.push({ id: "reserva", tone: "risco", title: "Mais do que a sua reserva", text: `O valor passa do que você tem guardado na reserva (${moneyText(reais(reserveSaved))}). Sairia do dinheiro dos seus objetivos ou das contas do mês.` });
    } else if (reserveAfter < reserveMin) {
      moment.push("não deixe a reserva abaixo de um mês de gastos");
      points.push({ id: "reserva", tone: "risco", title: "A reserva ficaria baixa", text: `Se sair da reserva, ela fica com ${moneyText(reais(reserveAfter))}, menos de um mês dos seus gastos (${moneyText(reais(reserveMin))}). A terceira lei do ouro: ele fica com quem o guarda com cautela.` });
    } else {
      points.push({ id: "reserva", tone: "ok", title: "A reserva aguenta", text: `Se sair da reserva, ela fica com ${moneyText(reais(reserveAfter))}${monthlyCost > 0 ? `, ${(reserveAfter / monthlyCost).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${reserveAfter / monthlyCost < 2 ? "mês" : "meses"} de gastos` : ""}.` });
    }
  }

  const term = Math.floor(input.termMonths ?? 0);
  let installment: number | null = null;
  let totalBack: number | null = null;
  if (term >= 1) {
    const r = rate / 100;
    installment = Math.ceil(r > 0 ? amount * r / (1 - Math.pow(1 + r, -term)) : amount / term);
    totalBack = installment * term;
  }

  const LEVELS: LendingVerdict[] = ["seguro", "cuidado", "arriscado"];
  const loanLevel = risk <= 1 ? 0 : risk <= 3 ? 1 : 2;
  /* O seu momento piora o veredito em um nível, nunca mais que isso. */
  const level = Math.min(2, loanLevel + (moment.length ? 1 : 0));
  const verdict = LEVELS[level];
  const momentText = moment.length ? `${moment.join(" e ")}.` : "";
  const headline = verdict === "seguro" ? "Mathon emprestaria" : verdict === "cuidado" ? "Empreste com cuidado" : loanLevel === 2 ? "Mathon não emprestaria" : "Agora não é a hora";
  const summary = verdict === "seguro"
    ? category === "garantia" ? "Há um bem que cobre o valor e o resto do quadro é bom. Mesmo assim, deixe tudo combinado por escrito." : "A pessoa tem como pagar e o resto do quadro é bom. Deixe valor, parcelas e datas combinados por escrito."
    : loanLevel === 0
      ? `O empréstimo em si é bom, mas o seu momento pede cautela: ${momentText} Se for emprestar, empreste menos.`
      : verdict === "cuidado"
        ? "Há pontos fracos. Mais vale um pouco de cautela do que um grande arrependimento: empreste menos, peça uma garantia ou combine parcelas que caibam na renda da pessoa."
        : loanLevel === 2
          ? "Do jeito que está, é o tipo de empréstimo que se perde. Se quiser ajudar mesmo assim, dê só o que aceitaria perder, sem tocar na reserva, e não conte com a volta."
          : `O empréstimo já tem pontos fracos e o seu momento também não ajuda: ${momentText} Mais vale um pouco de cautela do que um grande arrependimento.`;

  const income = cents(input.income);
  const hourly = cents(input.hourly);
  return {
    verdict, category, headline, summary, points,
    installment: installment !== null ? reais(installment) : null,
    totalBack: totalBack !== null ? reais(totalBack) : null,
    interest: totalBack !== null ? reais(totalBack - amount) : null,
    tenths: income > 0 ? amount / (income * 0.1) : null,
    hours: hourly > 0 ? Math.ceil(amount / hourly) : null,
    reserveAfter: reserveAfter !== null ? reais(reserveAfter) : null,
    reserveMonthsAfter: reserveAfter !== null && monthlyCost > 0 ? Math.max(0, reserveAfter) / monthlyCost : null,
  };
}
