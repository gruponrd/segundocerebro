import { useState } from "react";
import { Check, CheckCircle2, Plus, X } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { type Creditor } from "@/data/financialData";
import { money } from "@/lib/planningTools";
import { CREDITOR_STATUS, creditorDueStatus } from "@/lib/creditorStatus";

interface CreditorWidgetProps {
  creditors: Creditor[];
  onAdd: (name: string, totalDebt: number) => void;
  onRemove: (id: string) => void;
  onUpdate: (id: string, updates: Partial<Pick<Creditor, "name" | "totalDebt" | "amountPaid" | "interestRate" | "dueDate">>) => void;
}

const rate = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

function CreditorCard({ c, onRemove, onUpdate }: {
  c: Creditor;
  onRemove: (id: string) => void;
  onUpdate: CreditorWidgetProps["onUpdate"];
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const [debt, setDebt] = useState(String(c.totalDebt));
  const [paid, setPaid] = useState(String(c.amountPaid));
  const [interest, setInterest] = useState(c.interestRate === undefined ? "" : String(c.interestRate));
  const [due, setDue] = useState(c.dueDate ?? "");

  const remaining = Math.max(0, c.totalDebt - c.amountPaid);
  const pct = c.totalDebt > 0 ? Math.min(100, (c.amountPaid / c.totalDebt) * 100) : 0;
  const isComplete = pct >= 100;
  const cfg = CREDITOR_STATUS[creditorDueStatus(c.dueDate)];
  const StatusIcon = isComplete ? CheckCircle2 : cfg.icon;
  const startEditing = () => { setName(c.name); setDebt(String(c.totalDebt)); setPaid(String(c.amountPaid)); setInterest(c.interestRate === undefined ? "" : String(c.interestRate)); setDue(c.dueDate ?? ""); setEditing(true); };

  const handleSave = () => {
    const d = parseFloat(debt);
    const p = parseFloat(paid);
    /* Taxa vazia = não informada; 0 = sem juros. */
    const r = interest.trim() === "" ? undefined : parseFloat(interest.replace(",", "."));
    if (name.trim() && !isNaN(d) && !isNaN(p) && d > 0 && p >= 0 && (r === undefined || (Number.isFinite(r) && r >= 0 && r <= 100))) {
      onUpdate(c.id, { name: name.trim(), totalDebt: d, amountPaid: Math.min(p, d), interestRate: r, dueDate: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : undefined });
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="space-y-2 rounded-xl border border-border/60 bg-secondary/30 p-4">
        <label className="block space-y-1 text-xs text-muted-foreground">Nome
          <Input aria-label="Nome do credor" value={name} onChange={(e) => setName(e.target.value)} className="h-8 rounded-lg text-sm" autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs text-muted-foreground">Dívida total (R$)
            <Input type="number" aria-label="Dívida total em reais" value={debt} onChange={(e) => setDebt(e.target.value)} className="h-8 rounded-lg text-sm" />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">Já pago (R$)
            <Input type="number" aria-label="Valor pago em reais" value={paid} onChange={(e) => setPaid(e.target.value)} className="h-8 rounded-lg text-sm" />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">Juros (% ao mês)
            <Input inputMode="decimal" aria-label="Juros ao mês em porcentagem" placeholder="Vazio: não sei" value={interest} onChange={(e) => setInterest(e.target.value)} className="h-8 rounded-lg text-sm" />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">Próximo vencimento
            <Input type="date" aria-label="Próximo vencimento" value={due} onChange={(e) => setDue(e.target.value)} className="h-8 rounded-lg text-sm" />
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">Juros pagos todo mês não mudam a dívida total: lance-os como saída no Fluxo. Só o que passar dos juros abate o saldo.</p>
        <div className="flex justify-end gap-1">
          <button onClick={handleSave} aria-label="Salvar credor" className="icon-action text-income hover:bg-income/20"><Check className="h-4 w-4" /></button>
          <button onClick={() => setEditing(false)} aria-label="Cancelar edição de credor" className="icon-action text-expense hover:bg-expense/20"><X className="h-4 w-4" /></button>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-3 rounded-xl border bg-card/80 p-4 ${isComplete ? "border-chart-2/30" : cfg.border}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button type="button" aria-label={`Editar credor ${c.name}`} onClick={startEditing}
            className={`min-h-8 rounded text-left text-sm font-semibold transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere] ${isComplete ? "text-income line-through" : "text-foreground"}`}>
            {c.name}
          </button>
          <p className="text-xs text-muted-foreground">Saldo: <span className="text-money font-semibold text-foreground">{money(remaining)}</span></p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${isComplete ? "bg-chart-2/10 text-chart-2" : `${cfg.bg} ${cfg.color}`}`}>
            <StatusIcon className="h-3 w-3" aria-hidden />{isComplete ? "Quitado" : cfg.label}
          </span>
          <button aria-label={`Excluir credor ${c.name}`} onClick={() => onRemove(c.id)} className="icon-action text-muted-foreground hover:bg-expense/20 hover:text-expense">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {(!!c.interestRate || c.dueDate) && <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {!!c.interestRate && c.interestRate > 0 && <span>Juros: <span className="font-medium text-foreground">{rate(c.interestRate)}% a.m.</span></span>}
        {c.dueDate && <span>Vencimento: <span className="font-medium text-foreground">{new Date(`${c.dueDate}T00:00:00`).toLocaleDateString("pt-BR")}</span></span>}
      </div>}

      <div>
        <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
          <span>{pct.toFixed(0)}% quitado</span>
          <button type="button" aria-label={`Editar valor pago a ${c.name}`} onClick={startEditing} className="text-money rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            {money(c.amountPaid)} de {money(c.totalDebt)}
          </button>
        </div>
        <Progress value={pct} className={`h-2 bg-secondary ${isComplete ? "[&>div]:bg-chart-2" : cfg.bar}`} />
      </div>
    </div>
  );
}

/** Lista única de credores: situação, juros, vencimento, progresso, edição e cadastro. */
export function CreditorWidget({ creditors, onAdd, onRemove, onUpdate }: CreditorWidgetProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDebt, setNewDebt] = useState("");

  const handleAdd = () => {
    const val = parseFloat(newDebt);
    if (newName.trim() && !isNaN(val) && val > 0) {
      onAdd(newName.trim(), val);
      setNewName("");
      setNewDebt("");
      setAdding(false);
    }
  };

  return (
    <div className="space-y-3">
      {creditors.length > 0 ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {creditors.map((c) => <CreditorCard key={c.id} c={c} onRemove={onRemove} onUpdate={onUpdate} />)}
      </div> : <p className="text-sm text-muted-foreground">Nenhum credor cadastrado.</p>}

      {adding ? (
        <div className="max-w-md space-y-2 rounded-xl bg-secondary/30 p-3">
          <Input aria-label="Nome do novo credor" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome do credor" className="h-8 rounded-lg text-sm" autoFocus />
          <Input type="number" aria-label="Dívida do novo credor em reais" value={newDebt} onChange={(e) => setNewDebt(e.target.value)} placeholder="Valor da dívida" className="h-8 rounded-lg text-sm" />
          <div className="flex justify-end gap-1">
            <button onClick={handleAdd} aria-label="Salvar credor" className="icon-action text-income hover:bg-income/20"><Check className="h-4 w-4" /></button>
            <button onClick={() => setAdding(false)} aria-label="Cancelar edição de credor" className="icon-action text-expense hover:bg-expense/20"><X className="h-4 w-4" /></button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="flex min-h-10 items-center gap-1.5 rounded text-sm text-muted-foreground transition-colors hover:text-primary">
          <Plus className="h-4 w-4" /> Adicionar credor
        </button>
      )}
    </div>
  );
}
