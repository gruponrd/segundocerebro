import { useId, useState } from "react";
import { Hourglass } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { Input } from "@/components/ui/input";
import { goalMonthlyAmount } from "@/lib/goalAllocation";
import { money } from "@/lib/planningTools";

/** Quantos dias um gasto extra atrasa um objetivo, pela parcela mensal definida para ele. */
export function GoalDelayCheck() {
  const { goals } = useFinanceStore();
  const ids = useId();
  const active = goals.filter(goal => goal.savedAmount < goal.targetAmount);
  const [goalId, setGoalId] = useState("");
  const [value, setValue] = useState("");
  const goal = active.find(item => item.id === goalId) ?? active[0];
  const amount = parseFloat(value.replace(",", "."));
  const monthly = goal ? goalMonthlyAmount(goal) : 0;
  const days = goal && monthly > 0 && amount > 0 ? Math.ceil(amount / (monthly / 30)) : 0;

  return (
    <section className="glass-card rounded-2xl p-5" aria-labelledby={`${ids}-title`}>
      <div className="mb-1 flex items-center gap-2">
        <Hourglass className="h-4 w-4 text-primary" aria-hidden />
        <h3 id={`${ids}-title`} className="text-sm font-semibold text-foreground">Quanto um gasto atrasa seu objetivo</h3>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">Antes de uma compra fora do plano, veja quantos dias ela empurra a meta.</p>
      {active.length === 0 ? <p className="text-xs text-muted-foreground">Crie um objetivo para ver o impacto de um gasto.</p> : <>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground" htmlFor={`${ids}-goal`}>Objetivo
            <select id={`${ids}-goal`} value={goal?.id ?? ""} onChange={event => setGoalId(event.target.value)}
              className="flex h-9 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              {active.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground" htmlFor={`${ids}-value`}>Valor do gasto (R$)
            <Input id={`${ids}-value`} type="number" inputMode="decimal" min={0} value={value} onChange={event => setValue(event.target.value)} className="h-9 rounded-xl text-sm" />
          </label>
        </div>
        {goal && monthly <= 0 && <p className="mt-3 text-xs text-muted-foreground">Defina a parcela mensal de {goal.title} em "Sua economia, dividida entre sonhos" para calcular o atraso.</p>}
        {days > 0 && goal && <div className="mt-3 rounded-xl border border-primary/20 bg-primary/10 p-3" role="status">
          <p className="text-sm leading-relaxed text-foreground">
            Este gasto adia <strong className="text-primary">{goal.title}</strong> em{" "}
            <strong className="text-expense">{days} {days === 1 ? "dia" : "dias"}</strong>{days >= 60 ? ` (cerca de ${Math.round(days / 30)} meses)` : ""}.
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Base: parcela de {money(monthly)} por mês para este objetivo.</p>
        </div>}
      </>}
    </section>
  );
}
