import { Link } from "react-router-dom";
import { ArrowUpRight, CreditCard } from "lucide-react";
import type { Bank, CashflowMonth, Creditor } from "@/data/financialData";
import { debtProjection } from "@/lib/debtProjection";
import { AnimatedAmount } from "./AnimatedAmount";
import { ProposalHealthScore } from "./ProposalHealthScore";

export function OverviewDebtCard({ banks, creditors, month, showHealth = true }: { banks: Bank[]; creditors: Creditor[]; month: CashflowMonth; showHealth?: boolean }) {
  const debt = debtProjection(banks, creditors, month);
  const period = `${month.month}/${month.year}`;
  return <section className="sc-panel sc-debt" aria-labelledby="cl-primary-debt-title">
    <div className="sc-panel-head"><h2 id="cl-primary-debt-title">{debt.isCurrentMonth ? "Dívida total em aberto" : debt.isProjection ? "Dívida restante prevista" : "Dívida atual em aberto"}</h2><CreditCard size={17} aria-hidden /></div>
    {debt.isCurrentMonth ? <div className="sc-debt-values">
      <div role="group" aria-label="Dívida total hoje"><span>Em aberto hoje</span><AnimatedAmount value={debt.currentDebt} /></div>
      <div role="group" aria-label="Dívida prevista ao final do mês"><span>Prevista no fim do mês</span><AnimatedAmount value={debt.remaining} /></div>
    </div> : <AnimatedAmount value={debt.remaining} />}
    <p className="sc-note">{debt.isCurrentMonth ? `A previsão considera o pagamento das parcelas de ${period}.` : debt.isProjection ? `Após as parcelas previstas até ${period}, incluindo este mês.` : "Saldo atual. Não há histórico suficiente para reconstruir a dívida daquele mês."}</p>
    <dl className="sc-debt-split"><div><dt>{debt.isCurrentMonth ? "Em cartões hoje" : "Em cartões"}</dt><dd><AnimatedAmount value={debt.isCurrentMonth ? debt.cardsCurrent : debt.cardsRemaining} /></dd></div><div><dt>{debt.isCurrentMonth ? "Empréstimo/Crédito hoje" : "Empréstimo/Crédito"}</dt><dd><AnimatedAmount value={debt.isCurrentMonth ? debt.loansCurrent : debt.loansRemaining} /></dd></div><div><dt>Com credores</dt><dd><AnimatedAmount value={debt.creditorsRemaining} /></dd></div></dl>
    {debt.isProjection && <p className="sc-note">{!debt.isCurrentMonth && <span className="block">Em aberto hoje: <strong><AnimatedAmount value={debt.currentDebt} /></strong></span>}<span className="block">Redução prevista até {period}: <strong><AnimatedAmount value={debt.projectedPayments} /></strong></span></p>}
    {showHealth && <ProposalHealthScore />}
    <Link to="/cartoes/dividas" className="sc-text-link">Ver detalhes da dívida <ArrowUpRight size={14} aria-hidden /></Link>
  </section>;
}
