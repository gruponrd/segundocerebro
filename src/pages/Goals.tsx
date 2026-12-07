import { money } from "@/lib/planningTools";
import { useState, useMemo } from "react";
import { useFinanceStore } from "@/stores/financeStore";
import { PageHeader } from "@/components/PageHeader";
import { Target, Plus, ArrowRight, Check, X, Pencil, Trash2, CalendarClock, TrendingUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GoalDelayCheck } from "@/components/GoalDelayCheck";
import { DreamBoard } from "@/components/DreamBoard";
import { GoalAllocation } from "@/components/GoalAllocation";
import { goalMonthlyAmount, toCents } from "@/lib/goalAllocation";
import { periodLabel, type GoalPriority } from "@/lib/advisor";
import type { Goal } from "@/data/financialData";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/* ─── Goal card ─── */
function WaveFillCard({ children, className = "" }: { percent: number; color: string; children: React.ReactNode; className?: string }) {
  return <article className={className}>{children}</article>;
}

/* ─── Projection Calculator ─── */
function ProjectionBadge({
  remaining,
  monthlySavings,
  color,
}: {
  remaining: number;
  monthlySavings: number;
  color: string;
}) {
  const projection = useMemo(() => {
    if (remaining <= 0) return { text: "Objetivo atingido", months: 0, date: "" };
    if (monthlySavings <= 0) return { text: "Defina a parcela mensal desta meta", months: 0, date: "" };

    const monthsNeeded = Math.ceil(remaining / monthlySavings);
    const now = new Date();
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthsNeeded, 1);

    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    const dateStr = `${monthNames[targetDate.getMonth()]}/${targetDate.getFullYear()}`;

    return { text: dateStr, months: monthsNeeded, date: dateStr };
  }, [remaining, monthlySavings]);

  if (remaining <= 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-income/10 border border-income/20">
        <Sparkles className="w-4 h-4 text-income" />
        <span className="text-xs font-medium text-income">{projection.text}</span>
      </div>
    );
  }

  if (monthlySavings <= 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted/50">
        <CalendarClock className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-[11px] text-muted-foreground">{projection.text}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-secondary/60 border border-border/30">
      <CalendarClock className="w-3.5 h-3.5" style={{ color: `hsl(${color})` }} />
      <div>
        <p className="text-[11px] text-muted-foreground leading-tight">Projeção de conquista</p>
        <p className="text-sm font-semibold text-foreground">
          {projection.text}
          <span className="text-[11px] font-normal text-muted-foreground ml-1.5">
            ({projection.months} {projection.months === 1 ? "mês" : "meses"})
          </span>
        </p>
      </div>
    </div>
  );
}

/* ─── Overall Progress Bar ─── */
function OverallProgressBar({ percent, saved, total }: { percent: number; saved: number; total: number }) {
  return (
    <section className="sc-panel sc-goal-total" aria-label="Progresso de todos os objetivos">
      <div><p className="sc-label">Guardado em todos os objetivos</p><p className="sc-figure">{percent.toFixed(0)}%</p></div>
      <p className="sc-goal-total-values"><span className="text-money text-income">{money(saved)}</span> de <span className="text-money">{money(total)}</span></p>
      <div className="sc-progress" role="progressbar" aria-label="Progresso geral" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(percent, 100))}><span style={{ width: `${Math.min(percent, 100)}%` }} /></div>
    </section>
  );
}

/* ─── Prazo e prioridade (usados pelo Consultor) ─── */
const toMonthInput = (period?: number) => period === undefined ? "" : `${Math.floor(period / 12)}-${String(period % 12 + 1).padStart(2, "0")}`;
const fromMonthInput = (value: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 12 + Number(match[2]) - 1 : undefined;
};
const PRIORITY_OPTIONS: { value: GoalPriority; label: string }[] = [{ value: "alta", label: "Alta" }, { value: "media", label: "Média" }, { value: "baixa", label: "Baixa" }];
const selectClass = "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground";

function GoalPlanFields({ deadline, priority, onDeadline, onPriority, compact = false }: { deadline: string; priority: GoalPriority; onDeadline: (value: string) => void; onPriority: (value: GoalPriority) => void; compact?: boolean }) {
  return <div className={compact ? "grid gap-2" : "grid gap-3"}>
    <label className="grid gap-1 text-xs text-muted-foreground">Prazo (opcional)<Input type="month" value={deadline} onChange={(e) => onDeadline(e.target.value)} className={compact ? "h-8 text-sm rounded-lg" : "rounded-xl"} /></label>
    <label className="grid gap-1 text-xs text-muted-foreground">Prioridade<select value={priority} onChange={(e) => onPriority(e.target.value as GoalPriority)} className={compact ? selectClass.replace("h-10", "h-8").replace("rounded-xl", "rounded-lg") : selectClass}>{PRIORITY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
  </div>;
}

/* ─── Main Page ─── */
export default function GoalsPage() {
  const { goals, depositToGoal, addGoal, removeGoal, updateGoal, savingsGoalMonth } = useFinanceStore();
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [addingGoal, setAddingGoal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [newEmoji, setNewEmoji] = useState("🎯");
  const [newDeadline, setNewDeadline] = useState("");
  const [newPriority, setNewPriority] = useState<GoalPriority>("media");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editPriority, setEditPriority] = useState<GoalPriority>("media");

  const handleDeposit = () => {
    if (!depositGoalId || !depositAmount) return;
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount <= 0) return;
    depositToGoal(depositGoalId, amount);
    setDepositGoalId(null);
    setDepositAmount("");
  };

  const handleAddGoal = () => {
    const val = parseFloat(newTarget);
    if (newTitle.trim() && !isNaN(val) && val > 0) {
      addGoal(newTitle.trim(), val, { image: newEmoji.trim() || undefined, deadline: fromMonthInput(newDeadline), priority: newPriority });
      setNewTitle("");
      setNewTarget("");
      setNewEmoji("🎯");
      setNewDeadline("");
      setNewPriority("media");
      setAddingGoal(false);
    }
  };

  const handleSaveEdit = () => {
    if (!editingId) return;
    const val = parseFloat(editTarget);
    if (editTitle.trim() && !isNaN(val) && val > 0) {
      updateGoal(editingId, { title: editTitle.trim(), targetAmount: val, deadline: fromMonthInput(editDeadline), priority: editPriority });
    }
    setEditingId(null);
  };

  const startEdit = (g: Goal) => {
    setEditingId(g.id);
    setEditTitle(g.title);
    setEditTarget(String(g.targetAmount));
    setEditDeadline(toMonthInput(g.deadline));
    setEditPriority(g.priority ?? "media");
  };

  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalSaved = goals.reduce((s, g) => s + g.savedAmount, 0);
  const overallPercent = totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0;

  const depositGoal = goals.find((g) => g.id === depositGoalId);
  const overBudget = goals.reduce((sum, g) => sum + toCents(goalMonthlyAmount(g)), 0) > toCents(savingsGoalMonth);

  return (
    <div className="page-container">
      <div className="mb-6">
        <PageHeader title="Objetivos" description="Quanto já está guardado em cada objetivo e quando ele deve ser atingido." actions={
          <Button variant="outline" size="sm" className="gap-2" onClick={() => setAddingGoal(true)}>
            <Plus className="w-4 h-4" aria-hidden /> Novo objetivo
          </Button>
        } />

        <OverallProgressBar percent={overallPercent} saved={totalSaved} total={totalTarget} />
      </div>

      {/* Goal Cards Grid */}
      <div className="sc-goal-grid">
        {goals.map((goal) => {
          const pct = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
          const remaining = Math.max(goal.targetAmount - goal.savedAmount, 0);
          const isEditing = editingId === goal.id;
          const isComplete = remaining <= 0;

          return (
            <WaveFillCard
              key={goal.id}
              percent={pct}
              color={goal.color}
              className="sc-panel sc-goal group"
            >
              <div>
                {/* Top row: emoji + actions */}
                <div className="flex items-start justify-between mb-3">
                  <div className="sc-goal-mark" aria-hidden>{goal.image}</div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                    <button
                      aria-label={`Editar objetivo ${goal.title}`}
                      onClick={() => startEdit(goal)}
                      className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-all"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      aria-label={`Excluir objetivo ${goal.title}`}
                      onClick={() => removeGoal(goal.id)}
                      className="p-1.5 rounded-lg hover:bg-expense/20 text-muted-foreground hover:text-expense transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Title */}
                {isEditing ? (
                  <div className="space-y-2 mb-4">
                    <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="h-8 text-sm rounded-lg" autoFocus />
                    <Input type="number" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} placeholder="Valor alvo" className="h-8 text-sm rounded-lg" />
                    <GoalPlanFields compact deadline={editDeadline} priority={editPriority} onDeadline={setEditDeadline} onPriority={setEditPriority} />
                    <div className="flex gap-1">
                      <button onClick={handleSaveEdit} className="p-1 rounded hover:bg-income/20 text-income"><Check className="w-4 h-4" /></button>
                      <button onClick={() => setEditingId(null)} className="p-1 rounded hover:bg-expense/20 text-expense"><X className="w-4 h-4" /></button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="sc-goal-title">{goal.title}</h3>
                    {(goal.deadline !== undefined || goal.priority) && <p className="-mt-1 mb-3 text-xs text-muted-foreground">{goal.deadline !== undefined ? `Prazo: ${periodLabel(goal.deadline, "short")}` : "Sem prazo"} · prioridade {PRIORITY_OPTIONS.find(option => option.value === (goal.priority ?? "media"))!.label.toLocaleLowerCase("pt-BR")}</p>}
                  </>
                )}

                {/* Progress display */}
                <div className="mb-4">
                  {/* Percentage + bar */}
                  <div className="flex items-end gap-2 mb-2">
                    <span
                      className="sc-figure"
                      style={{ color: isComplete ? "hsl(var(--income))" : `hsl(${goal.color})` }}
                    >
                      {pct.toFixed(0)}%
                    </span>
                    {isComplete && <Sparkles className="w-5 h-5 text-income mb-1" />}
                  </div>
                  <div className="relative h-2 rounded-full bg-secondary/80 overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all duration-1000 ease-out"
                      style={{
                        width: `${Math.min(pct, 100)}%`,
                        background: isComplete
                          ? "hsl(var(--income))"
                          : `linear-gradient(90deg, hsl(${goal.color}), hsl(${goal.color} / 0.7))`,
                      }}
                    />
                  </div>
                </div>

                {/* Money details */}
                <div className="space-y-1.5 text-sm mb-4">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Guardado</span>
                    <span className="text-money text-income">{money(goal.savedAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Faltam</span>
                    <span className="text-money text-foreground">{money(remaining)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Meta</span>
                    <span className="text-money text-foreground">{money(goal.targetAmount)}</span>
                  </div>
                </div>

                {/* Projection */}
                <div className="mb-4">
                  <ProjectionBadge
                    remaining={remaining}
                    monthlySavings={overBudget ? 0 : goalMonthlyAmount(goal)}
                    color={goal.color}
                  />
                </div>

                {/* Deposit button */}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full rounded-xl border-border/50 hover:border-primary/50 gap-2 transition-all"
                  onClick={() => setDepositGoalId(goal.id)}
                  disabled={isComplete}
                >
                  {isComplete ? (
                    <>
                      <Sparkles className="w-4 h-4" aria-hidden /> Atingido
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> Depositar
                    </>
                  )}
                </Button>
              </div>
            </WaveFillCard>
          );
        })}
      </div>

      <div className="my-6"><GoalAllocation />{overBudget && <p role="alert" className="mt-3 text-sm text-destructive">A divisão salva ultrapassa a economia mensal atual. Ajuste o plano para atualizar as projeções.</p>}</div>

      {/* Impacto de um gasto na meta e mural de inspiração */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <GoalDelayCheck />
        <DreamBoard />
      </div>

      {/* Deposit dialog */}
      <Dialog open={!!depositGoalId} onOpenChange={(open) => !open && setDepositGoalId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">Depositar no objetivo</DialogTitle>
          </DialogHeader>
          {depositGoal && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-secondary/40">
                <span className="text-3xl">{depositGoal.image}</span>
                <div>
                  <p className="text-sm font-semibold text-foreground">{depositGoal.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Faltam {money(Math.max(depositGoal.targetAmount - depositGoal.savedAmount, 0))}
                  </p>
                </div>
              </div>
              <Input
                type="number"
                placeholder="Valor (R$)"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="rounded-xl"
                min={0}
                autoFocus
              />
              <Button className="w-full rounded-xl gap-2" onClick={handleDeposit}>
                <ArrowRight className="w-4 h-4" aria-hidden /> Confirmar depósito
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add goal dialog */}
      <Dialog open={addingGoal} onOpenChange={setAddingGoal}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">Novo objetivo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex gap-2">
              <Input
                value={newEmoji}
                onChange={(e) => setNewEmoji(e.target.value)}
                className="rounded-xl w-16 text-center text-2xl"
                maxLength={2}
              />
              <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Nome do objetivo" className="rounded-xl flex-1" autoFocus />
            </div>
            <Input type="number" value={newTarget} onChange={(e) => setNewTarget(e.target.value)} placeholder="Valor alvo (R$)" className="rounded-xl" min={0} />
            <GoalPlanFields deadline={newDeadline} priority={newPriority} onDeadline={setNewDeadline} onPriority={setNewPriority} />
            <p className="text-sm text-muted-foreground">Com prazo, o Consultor calcula quanto guardar por mês para chegar lá a tempo.</p>
            <Button className="w-full rounded-xl gap-2" onClick={handleAddGoal}>
              <Plus className="w-4 h-4" aria-hidden /> Criar objetivo
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
