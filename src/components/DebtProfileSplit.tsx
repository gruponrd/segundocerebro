import type { Bank, Creditor } from "@/data/financialData";
import { money } from "@/lib/planningTools";
import { FINANCE_TERMS, creditorDebt, debtByProfile, remainingBankDebt } from "@/lib/financeCalculations";
import { isInvestmentBank } from "@/lib/bankCategory";

const OWN_COLOR = "#c6f16d";
const INVESTMENT_COLOR = "#b9b5ff";

/** Dívida total dividida pelo perfil de cada cartão ou empréstimo. Credores contam como dívida própria. */
export function DebtProfileSplit({ banks, creditors }: { banks: Bank[]; creditors: Creditor[] }) {
  const split = debtByProfile(banks, creditors);
  const total = split.own + split.investment;
  const active = banks.filter(bank => bank.status !== "cancelado" && remainingBankDebt(bank) > 0);
  const own = active.filter(bank => !isInvestmentBank(bank));
  const investment = active.filter(isInvestmentBank);
  const withCreditors = creditorDebt(creditors);
  const pct = (value: number) => total > 0 ? Math.round((value / total) * 100) : 0;

  const column = (label: string, hint: string, value: number, color: string, items: Bank[], extra?: { label: string; value: number }) => <div className="min-w-0">
    <p className="sc-label flex items-center gap-2"><span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />{label}<span className="ml-auto tabular-nums">{pct(value)}%</span></p>
    <p className="sc-figure mt-1">{money(value)}</p>
    <p className="sc-note mt-1">{hint}</p>
    {(items.length > 0 || (extra && extra.value > 0)) && <ul className="mt-3 space-y-1.5 text-sm">
      {items.map(bank => <li key={bank.id} className="flex justify-between gap-3"><span className="truncate text-muted-foreground">{bank.name}</span><span className="tabular-nums">{money(remainingBankDebt(bank))}</span></li>)}
      {extra && extra.value > 0 && <li className="flex justify-between gap-3"><span className="truncate text-muted-foreground">{extra.label}</span><span className="tabular-nums">{money(extra.value)}</span></li>}
    </ul>}
  </div>;

  return <section className="sc-panel" aria-labelledby="debt-profile-title">
    <div className="sc-panel-head"><div><h2 id="debt-profile-title">Perfil da dívida</h2><p>O que é dívida própria e o que é investimento pago em parcelas. A soma é a {FINANCE_TERMS.totalDebt.label.toLocaleLowerCase("pt-BR")}.</p></div></div>
    <div className="flex h-2.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
      <span style={{ width: `${total > 0 ? (split.own / total) * 100 : 100}%`, background: OWN_COLOR }} />
      <span style={{ width: `${total > 0 ? (split.investment / total) * 100 : 0}%`, background: INVESTMENT_COLOR }} />
    </div>
    <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
      {column(FINANCE_TERMS.ownDebt.label, "Cartões e empréstimos com perfil de dívida própria, mais credores.", split.own, OWN_COLOR, own, { label: "Credores", value: withCreditors })}
      {column(FINANCE_TERMS.investmentDebt.label, investment.length ? "Gastos planejados pagos em parcelas, como mudança ou reforma." : "Nenhum cartão marcado. Em Cartões, abra Detalhes e escolha o perfil \"Investimento parcelado\".", split.investment, INVESTMENT_COLOR, investment)}
    </div>
  </section>;
}
