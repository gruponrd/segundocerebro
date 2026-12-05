import { useMemo } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Gauge } from "lucide-react";
import type { Bank, Creditor } from "@/data/financialData";
import { getCardColor } from "@/data/cardColors";
import { money } from "@/lib/planningTools";
import { FINANCE_TERMS, debtByCategory, debtByProfile, remainingBankDebt } from "@/lib/financeCalculations";
import { isInvestmentBank } from "@/lib/bankCategory";
import { useFinanceStore } from "@/stores/financeStore";

/* Cores validadas para fundo escuro (mesma paleta da rosca do Início). */
const CATEGORY_COLORS = { cards: "#338ced", loans: "#d28e05", creditors: "#e24d8b" } as const;
const OWN_COLOR = "#c6f16d";
const INVESTMENT_COLOR = "#b9b5ff";

type Item = { id: string; name: string; value: number; color: string; detail?: string; tag?: string; alert?: string };
type Category = { key: keyof typeof CATEGORY_COLORS; label: string; hint: string; value: number; count: string; items: Item[]; empty: string };

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const creditorLeft = (c: Creditor) => Math.max(0, Math.round((c.totalDebt - c.amountPaid) * 100) / 100);

function bankItem(bank: Bank): Item {
  const open = bank.installments.filter(i => i.status !== "pago");
  const overdue = open.filter(i => i.status === "atrasado").length;
  const next = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return {
    id: bank.id, name: bank.name, value: remainingBankDebt(bank), color: getCardColor(bank.color).hex,
    detail: `${plural(open.length, "parcela", "parcelas")}${next ? ` · próx. ${shortDate(next.dueDate)}` : ""}`,
    tag: isInvestmentBank(bank) ? "Investimento" : undefined,
    alert: overdue ? plural(overdue, "atrasada", "atrasadas") : undefined,
  };
}

/** Abertura da página de Dívidas: o total em aberto e o que compõe cada categoria. */
export function DebtOverview() {
  const store = useFinanceStore();
  const parts = debtByCategory(store.banks, store.creditors);
  const profile = debtByProfile(store.banks, store.creditors);
  const total = store.totalDebt;
  const pct = (value: number) => total > 0 ? Math.round(value / total * 100) : 0;

  const categories = useMemo<Category[]>(() => {
    const active = store.banks.filter(b => b.status !== "cancelado" && remainingBankDebt(b) > 0).sort((a, b) => remainingBankDebt(b) - remainingBankDebt(a));
    const cards = active.filter(b => b.category !== "emprestimo_credito").map(bankItem);
    const loans = active.filter(b => b.category === "emprestimo_credito").map(bankItem);
    const creditors = store.creditors.filter(c => creditorLeft(c) > 0).sort((a, b) => creditorLeft(b) - creditorLeft(a)).map(c => ({
      id: c.id, name: c.name, value: creditorLeft(c), color: CATEGORY_COLORS.creditors,
      detail: [c.interestRate ? `${c.interestRate.toLocaleString("pt-BR")}% a.m.` : "sem taxa informada", c.dueDate ? `vence ${shortDate(c.dueDate)}` : ""].filter(Boolean).join(" · "),
    }));
    return [
      { key: "cards", label: FINANCE_TERMS.cardDebt.label, hint: FINANCE_TERMS.cardDebt.hint, value: parts.cards, count: plural(cards.length, "cartão", "cartões"), items: cards, empty: "Nenhuma parcela em aberto nos cartões." },
      { key: "loans", label: FINANCE_TERMS.loanDebt.label, hint: FINANCE_TERMS.loanDebt.hint, value: parts.loans, count: plural(loans.length, "contrato", "contratos"), items: loans, empty: "Nenhum empréstimo em aberto. Em Cartões, um item com categoria Empréstimo/Crédito aparece aqui." },
      { key: "creditors", label: FINANCE_TERMS.creditorDebt.label, hint: FINANCE_TERMS.creditorDebt.hint, value: parts.creditors, count: plural(creditors.length, "credor", "credores"), items: creditors, empty: "Nenhum credor com saldo. Cadastre em Credores, mais abaixo." },
    ];
  }, [store.banks, store.creditors, parts.cards, parts.loans, parts.creditors]);

  /* Fatos rápidos: o que já foi pago, atrasos, próximo vencimento e ritmo. */
  const facts = useMemo(() => {
    const live = store.banks.filter(b => b.status !== "cancelado");
    const paidInstallments = store.banks.flatMap(b => b.installments.filter(i => i.status === "pago"));
    const paidTotal = paidInstallments.reduce((s, i) => s + i.installmentAmount, 0) + store.totalCreditorsPaid;
    const start = total + paidTotal;
    const overdue = store.banks.flatMap(b => b.installments.filter(i => i.status === "atrasado"));
    const months = new Set(paidInstallments.map(i => i.dueDate.slice(0, 7))).size;
    const avg = months ? paidInstallments.reduce((s, i) => s + i.installmentAmount, 0) / months : 0;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const liveIds = new Set(live.map(b => b.id));
    const next = store.allInstallments.find(i => liveIds.has(i.bankId) && new Date(`${i.dueDate}T00:00:00`) >= today);
    return {
      paidTotal, paidPct: start > 0 ? Math.round(paidTotal / start * 100) : 0,
      overdueCount: overdue.length, overdueValue: overdue.reduce((s, i) => s + i.installmentAmount, 0),
      next, pace: avg > 0 ? Math.ceil(total / avg) : 0, avg,
    };
  }, [store.banks, store.allInstallments, store.totalCreditorsPaid, total]);

  return <section className="dv-overview" aria-labelledby="dv-total-title">
    <div className="dv-total">
      <div>
        <p id="dv-total-title" className="dv-eyebrow">Total em aberto</p>
        <p className="dv-total-value">{money(total)}</p>
        <p className="dv-sub">{FINANCE_TERMS.totalDebt.hint}</p>
      </div>
      <div className="dv-profile" aria-label="Por perfil da dívida">
        <p><i style={{ background: OWN_COLOR }} />{FINANCE_TERMS.ownDebt.label}<strong>{money(profile.own)}</strong></p>
        <p><i style={{ background: INVESTMENT_COLOR }} />{FINANCE_TERMS.investmentDebt.label}<strong>{money(profile.investment)}</strong></p>
        <span className="dv-bar is-thin" aria-hidden><span style={{ width: `${pct(profile.own)}%`, background: OWN_COLOR }} /><span style={{ width: `${pct(profile.investment)}%`, background: INVESTMENT_COLOR }} /></span>
      </div>
    </div>

    <span className="dv-bar" role="img" aria-label={categories.map(c => `${c.label} ${money(c.value)} (${pct(c.value)}%)`).join("; ")}>
      {categories.map(c => <span key={c.key} style={{ width: `${pct(c.value)}%`, background: CATEGORY_COLORS[c.key] }} />)}
    </span>

    <div className="dv-categories">
      {categories.map(c => <article key={c.key} className="dv-category" aria-labelledby={`dv-cat-${c.key}`}>
        <header>
          <h3 id={`dv-cat-${c.key}`}><i style={{ background: CATEGORY_COLORS[c.key] }} />{c.label}</h3>
          <span>{pct(c.value)}%</span>
        </header>
        <p className="dv-category-value" title={c.hint}>{money(c.value)}</p>
        <p className="dv-sub">{c.items.length ? c.count : "Nada em aberto"}</p>
        {c.items.length ? <ul>
          {c.items.map(item => <li key={item.id}>
            <i style={{ background: item.color }} aria-hidden />
            <span className="dv-item-name"><strong>{item.name}</strong>{item.tag && <em>{item.tag}</em>}{item.alert && <b>{item.alert}</b>}<small>{item.detail}</small></span>
            <span className="dv-item-value">{money(item.value)}</span>
          </li>)}
        </ul> : <p className="dv-empty">{c.empty}</p>}
      </article>)}
    </div>

    <dl className="dv-facts">
      <div><dt><CheckCircle2 aria-hidden />Já pago</dt><dd>{money(facts.paidTotal)}</dd><small>{facts.paidPct}% do que foi registrado</small></div>
      <div className={facts.overdueCount ? "is-alert" : undefined}><dt><AlertTriangle aria-hidden />Parcelas atrasadas</dt><dd>{facts.overdueCount}</dd><small>{facts.overdueCount ? money(facts.overdueValue) : "Tudo em dia"}</small></div>
      <div><dt><CalendarClock aria-hidden />Próximo vencimento</dt><dd>{facts.next ? money(facts.next.installmentAmount) : "—"}</dd><small>{facts.next ? `${facts.next.bankName} · ${shortDate(facts.next.dueDate)}` : "Sem parcelas futuras"}</small></div>
      <div><dt><Gauge aria-hidden />No ritmo atual</dt><dd>{facts.pace ? plural(facts.pace, "mês", "meses") : "—"}</dd><small>{facts.avg ? `Média de ${money(Math.round(facts.avg))} pagos por mês` : "Sem histórico de pagamentos"}</small></div>
    </dl>
  </section>;
}
