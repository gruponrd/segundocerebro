import { useMemo } from "react";
import { AlertTriangle, Calculator, CheckCircle2, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { money } from "@/lib/planningTools";
import { averageMonthOutflow, FINANCE_TERMS } from "@/lib/financeCalculations";
import { incomeTotals } from "@/lib/incomeSources";
import { useFinanceStore } from "@/stores/financeStore";

const STATUS = {
  ok: { label: "Renda cobre com folga", badge: "bg-chart-2/10 text-chart-2", bar: "bg-chart-2", Icon: CheckCircle2 },
  warn: { label: "Renda cobre, mas sem margem", badge: "bg-yellow-500/10 text-yellow-500", bar: "bg-yellow-500", Icon: AlertTriangle },
  danger: { label: "Renda abaixo do ideal", badge: "bg-destructive/10 text-destructive", bar: "bg-destructive", Icon: TrendingDown },
};

/** Renda ideal: custo médio mensal + o necessário para quitar a dívida em 24 meses, com 20% de margem. */
export function IdealIncomeCard() {
  const store = useFinanceStore();
  const currentIncome = incomeTotals(store.incomeSources).net;
  const { avgCost, allocation, ideal, gap, status } = useMemo(() => {
    const avgCost = averageMonthOutflow(store.cashflowMonths, store.banks);
    const allocation = store.totalDebt > 0 ? store.totalDebt / 24 : 0;
    const ideal = (avgCost + allocation) * 1.2;
    const status: keyof typeof STATUS = currentIncome >= ideal ? "ok" : currentIncome >= ideal * 0.85 ? "warn" : "danger";
    return { avgCost, allocation, ideal, gap: ideal - currentIncome, status };
  }, [store.cashflowMonths, store.banks, store.totalDebt, currentIncome]);

  if (avgCost === 0 && allocation === 0) return null;
  const cfg = STATUS[status];
  const coverage = ideal > 0 ? (currentIncome / ideal) * 100 : 100;

  return (
    <Card className="glass-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-semibold">Renda ideal sugerida</CardTitle>
            <p className="text-xs text-muted-foreground">Quanto sua renda deveria ser para cobrir os custos e a dívida com folga</p>
          </div>
          <div className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${cfg.badge}`}>
            <cfg.Icon className="h-3.5 w-3.5" aria-hidden />
            {cfg.label}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-secondary/40 p-3">
            <p className="text-xs text-muted-foreground">Renda líquida ideal</p>
            <p className="text-money text-2xl font-bold text-primary">{money(Math.round(ideal))}</p>
            <p className="text-[11px] text-muted-foreground">com 20% de margem</p>
          </div>
          <div className="rounded-xl bg-secondary/40 p-3">
            <p className="text-xs text-muted-foreground">{FINANCE_TERMS.fixedIncome.label}</p>
            <p className="text-money text-2xl font-bold text-foreground">{money(currentIncome)}</p>
            <p className="text-[11px] text-muted-foreground">líquida, das fontes acima</p>
          </div>
          <div className="rounded-xl bg-secondary/40 p-3">
            <p className="text-xs text-muted-foreground">Diferença</p>
            <p className={`text-money text-2xl font-bold ${gap > 0 ? "text-destructive" : "text-chart-2"}`}>{money(Math.round(Math.abs(gap)))}</p>
            <p className="text-[11px] text-muted-foreground">{gap > 0 ? "faltam" : "sobram"} por mês</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Cobertura atual</span>
            <span className="font-semibold text-foreground">{coverage.toFixed(0)}% da renda ideal</span>
          </div>
          <div className="relative h-2.5 overflow-hidden rounded-full bg-secondary">
            <div className={`absolute inset-y-0 left-0 rounded-full ${cfg.bar}`} style={{ width: `${Math.min(coverage, 100)}%` }} />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
          <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <p className="text-xs leading-relaxed text-muted-foreground">
            Custo médio de <span className="text-money font-semibold text-foreground">{money(Math.round(avgCost))}</span> por mês
            (média das saídas, com parcelas de cartão, nos meses que já têm despesas lançadas), mais{" "}
            <span className="text-money font-semibold text-foreground">{money(Math.round(allocation))}</span> por mês para quitar a dívida
            total em 24 meses, com 20% de reserva.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
