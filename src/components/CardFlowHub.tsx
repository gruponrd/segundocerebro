import { CardPurchaseButton } from "@/components/CardPurchaseForm";
import { useMemo } from "react";
import { CreditCard, X } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { Checkbox } from "@/components/ui/checkbox";
import { getCategory, suggestCategory } from "@/data/categories";
import type { Bank, Installment } from "@/data/financialData";
import { BankLogo } from "@/components/BankLogo";
import { CashflowCategoryIcon } from "@/components/CashflowCategoryIcon";
import { CashflowPaymentTotals } from "@/components/CashflowPaymentTotals";
import { cashflowPeriod } from "@/lib/cashflowMonths";
import { defaultInstallmentDueDate } from "@/lib/cashflowDates";
import { installmentPeriods } from "@/lib/installmentDates";

/** Central de cartões dentro do Fluxo de Caixa: detalha parcelas do mês por cartão,
 *  permite baixar pagamentos e lançar gastos emergenciais — tudo refletido
 *  automaticamente no saldo usado dos cartões e no saldo final do mês. */
export function CardFlowHub({ ledger = false }: { ledger?: boolean }) {
  const { banks, currentCashflow, updateInstallment, removeInstallment } = useFinanceStore();
  const period = cashflowPeriod(currentCashflow);

  // Group this month's installments per card
  const perCard = useMemo(() => {
    return banks
      .filter((bank) => bank.status !== "cancelado")
      .map((bank) => {
        const items = period === undefined ? [] : bank.installments
          .filter(inst => installmentPeriods(inst.dueDate)?.reference === period)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        const totals = items.reduce((sums, installment) => {
          const cents = Math.round(installment.installmentAmount * 100);
          sums.total += cents;
          if (installment.status !== "pago") sums.open += cents;
          return sums;
        }, { total: 0, open: 0 });
        return { bank, items, ...totals };
      })
      .filter((g) => g.items.length > 0);
  }, [banks, period]);

  const grandTotal = perCard.reduce((s, g) => s + g.total, 0);
  const grandOpen = perCard.reduce((s, g) => s + g.open, 0);
  const purchaseButton = <CardPurchaseButton initialDate={defaultInstallmentDueDate(currentCashflow)}>Lançar compra no cartão</CardPurchaseButton>;

  const togglePaid = (bank: Bank, inst: Installment) => {
    updateInstallment(bank.id, inst.id, { status: inst.status === "pago" ? "pendente" : "pago" });
  };

  return (
    <div className="mb-4 p-3 rounded-xl bg-expense/5 border border-expense/10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <CreditCard aria-hidden className="w-3.5 h-3.5 shrink-0 text-expense" />
          {ledger ? <h3>Central de Cartões</h3> : "Central de Cartões"}
        </div>
        <CashflowPaymentTotals label="Valores da Central de Cartões" total={grandTotal / 100} open={grandOpen / 100} />
      </div>

      {/* Per-card breakdown */}
      {perCard.length === 0 && (
        <p className="text-xs text-muted-foreground mb-2">Nenhuma parcela de cartão neste mês.</p>
      )}
      <div className="space-y-3">
        {perCard.map(({ bank, items, total, open }) => (
          <div key={bank.id} className="rounded-lg bg-background/40 border border-border/20 p-2.5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex min-w-0 flex-1 basis-24 items-center gap-2">
                {bank.logoDataUrl ? (
                  <BankLogo bank={bank} size="sm" decorative />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: bank.color.startsWith("#") ? bank.color : `hsl(${bank.color})` }}
                  />
                )}
                <span className="text-xs font-semibold text-foreground [overflow-wrap:anywhere]">{bank.name}</span>
              </div>
              <CashflowPaymentTotals label={`Valores de ${bank.name}`} total={total / 100} open={open / 100} />
            </div>
            <div className="space-y-1">
              {items.map((inst) => {
                const paid = inst.status === "pago";
                const category = inst.category || suggestCategory(inst.description);
                const cat = ledger || inst.category ? getCategory(category) : null;
                return (
                  <div key={inst.id} className="flex items-center gap-2 text-xs group">
                    <Checkbox
                      aria-label={`${paid ? "Desmarcar" : "Confirmar"} pagamento da parcela de ${inst.description}`}
                      checked={paid}
                      onCheckedChange={() => togglePaid(bank, inst)}
                      className="h-3.5 w-3.5 rounded border-border data-[state=checked]:bg-income data-[state=checked]:border-income"
                    />
                    <span className={`truncate flex-1 ${paid ? "line-through text-muted-foreground" : "text-muted-foreground"}`}>
                      {inst.description}
                      {inst.totalInstallments > 1 && (
                        <span className="text-[9px] text-muted-foreground/70"> {inst.currentInstallment}/{inst.totalInstallments}</span>
                      )}
                    </span>
                    {cat && (
                      <span className={`hidden sm:inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8px] ${cat.bg} ${cat.color}`}>
                        {ledger ? <CashflowCategoryIcon category={category} /> : cat.emoji} {category === "eletronicos" && ledger ? "Eletrônicos" : cat.label}
                      </span>
                    )}
                    <time className="text-[9px] text-muted-foreground/70 shrink-0" dateTime={inst.dueDate}>{inst.dueDate.slice(8, 10)}/{inst.dueDate.slice(5, 7)}</time>
                    <span className={`text-money shrink-0 ${paid ? "line-through text-muted-foreground" : "text-foreground"}`}>
                      R$ {inst.installmentAmount.toLocaleString("pt-BR")}
                    </span>
                    <button
                      onClick={() => removeInstallment(bank.id, inst.id)}
                      aria-label={`Excluir parcela de ${inst.description}`}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-expense/20 text-muted-foreground hover:text-expense transition-all"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Quick add: gasto emergencial / lançamento preciso no cartão */}
      {!ledger && purchaseButton}
    </div>
  );
}
