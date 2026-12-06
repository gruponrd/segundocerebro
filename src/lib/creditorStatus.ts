import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";

/** Situação do vencimento de um credor: atrasado, vence em até 7 dias ou em dia. */
export function creditorDueStatus(dueDate?: string): "overdue" | "soon" | "ok" {
  if (!dueDate) return "ok";
  const due = new Date(`${dueDate}T00:00:00`);
  const diffDays = Math.ceil((due.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "overdue";
  if (diffDays <= 7) return "soon";
  return "ok";
}

export const CREDITOR_STATUS = {
  overdue: { color: "text-destructive", bg: "bg-destructive/10", border: "border-destructive/30", bar: "[&>div]:bg-destructive", icon: AlertTriangle, label: "Atrasado" },
  soon: { color: "text-yellow-500", bg: "bg-yellow-500/10", border: "border-yellow-500/30", bar: "[&>div]:bg-yellow-500", icon: Clock, label: "Vence em breve" },
  ok: { color: "text-chart-2", bg: "bg-chart-2/10", border: "border-border/60", bar: "[&>div]:bg-primary", icon: CheckCircle2, label: "Em dia" },
};
