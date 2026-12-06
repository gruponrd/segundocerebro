import { money } from "@/lib/planningTools";
import { useMemo } from "react";
import { DebtActionPlan } from "@/components/DebtActionPlan";
import { DebtTrackingChart } from "@/components/DebtTrackingChart";
import { PageHeader } from "@/components/PageHeader";
import { CreditorWidget } from "@/components/CreditorWidget";
import { CREDITOR_STATUS, creditorDueStatus } from "@/lib/creditorStatus";
import { useFinanceStore } from "@/stores/financeStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { History, Bell } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { ExportXlsxButton } from "@/components/ExportXlsxButton";
import { DebtOverview } from "@/components/DebtOverview";
import "@/styles/pages/debts.css";
import { remainingBankDebt } from "@/lib/financeCalculations";
import type { Bank, Creditor } from "@/data/financialData";

const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/* ───── Donut Chart ───── */

function DebtDonutChart({ data }: { data: { name: string; value: number; paid: number }[] }) {
  const chartData = data.filter(d => d.value > 0).map(d => ({
    name: d.name,
    remaining: d.value - d.paid,
    paid: d.paid,
    pct: d.value > 0 ? Math.round((d.paid / d.value) * 100) : 100,
  }));

  const COLORS = [
    "hsl(var(--primary))",
    "hsl(var(--chart-2))",
    "hsl(45, 100%, 50%)",
    "hsl(var(--destructive))",
    "hsl(280, 60%, 55%)",
    "hsl(200, 70%, 50%)",
  ];

  return (
    <Card className="glass-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">Quanto já foi pago de cada dívida</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="remaining"
                nameKey="name"
                cx="50%" cy="50%"
                innerRadius={55} outerRadius={80}
                stroke="hsl(var(--background))"
                strokeWidth={2}
              >
                {chartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} opacity={0.4} />
                ))}
              </Pie>
              <Pie
                data={chartData}
                dataKey="paid"
                nameKey="name"
                cx="50%" cy="50%"
                innerRadius={55} outerRadius={80}
                stroke="none"
              >
                {chartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="bg-popover/95 backdrop-blur-md border border-border rounded-xl px-3 py-2 shadow-xl text-xs">
                      <p className="font-semibold text-foreground">{d.name}</p>
                      <p className="text-muted-foreground">{d.pct}% quitado</p>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-1.5 mt-2">
          {chartData.map((d, i) => (
            <div key={d.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                <span className="text-muted-foreground">{d.name}</span>
              </div>
              <span className="font-semibold text-foreground">{d.pct}%</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ───── Pagamentos de dívidas ───── */

/** Parcelas de cartões e empréstimos marcadas como pagas, mais o total já pago a cada credor. Despesas do Fluxo não entram. */
function PaymentHistory({ banks, creditors }: { banks: Bank[]; creditors: Creditor[] }) {
  const installments = useMemo(() => banks
    .flatMap(bank => bank.installments.filter(item => item.status === "pago").map(item => ({ bank, item })))
    .sort((a, b) => b.item.dueDate.localeCompare(a.item.dueDate))
    .slice(0, 12), [banks]);
  const paidCreditors = creditors.filter(c => c.amountPaid > 0);

  if (installments.length === 0 && paidCreditors.length === 0) return null;
  const monthLabel = (date: string) => { const m = Number(date.slice(5, 7)); return m ? `${MONTHS_SHORT[m - 1]} de ${date.slice(0, 4)}` : "sem data"; };
  const rows = [
    ...installments.map(({ bank, item }) => ({ key: `i-${bank.id}-${item.id}`, label: item.description, detail: `${bank.name} · ${item.totalInstallments > 1 ? `parcela ${item.currentInstallment}/${item.totalInstallments}` : "à vista"} · ${monthLabel(item.dueDate)}`, amount: item.installmentAmount })),
    ...paidCreditors.map(c => ({ key: `c-${c.id}`, label: c.name, detail: "Credor · total pago até agora", amount: c.amountPaid })),
  ];

  return (
    <Card className="glass-card">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium text-muted-foreground">Pagamentos de dívidas</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground">Últimas parcelas pagas de cartões e empréstimos, e o que já foi pago a cada credor.</p>
      </CardHeader>
      <CardContent>
        <div className="relative space-y-0">
          {rows.map((e, i) => (
            <div key={e.key} className="flex gap-3 pb-3 last:pb-0">
              <div className="flex flex-col items-center">
                <div className="w-2 h-2 rounded-full bg-chart-2 mt-1.5" />
                {i < rows.length - 1 && <div className="w-px flex-1 bg-border/50" />}
              </div>
              <div className="flex-1 flex items-center justify-between gap-3 pb-2">
                <div className="min-w-0">
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">{e.label}</p>
                  <p className="text-[11px] text-muted-foreground">{e.detail}</p>
                </div>
                <span className="text-sm font-semibold text-chart-2 text-money">{money(e.amount)}</span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ───── Due Date Alerts ───── */

function DueDateAlerts({ creditors }: { creditors: ReturnType<typeof useFinanceStore>["creditors"] }) {
  const alerts = creditors
    .filter(c => c.amountPaid < c.totalDebt && c.dueDate)
    .map(c => {
      const status = creditorDueStatus(c.dueDate);
      const due = new Date(c.dueDate!);
      const diffDays = Math.ceil((due.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      return { ...c, status, diffDays };
    })
    .filter(c => c.status !== "ok")
    .sort((a, b) => a.diffDays - b.diffDays);

  if (alerts.length === 0) return null;

  return (
    <Card className="glass-card border-destructive/20">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-destructive" />
          <CardTitle className="text-sm font-medium text-destructive">Vencimentos de credores</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {alerts.map(a => {
          const cfg = CREDITOR_STATUS[a.status];
          return (
            <div key={a.id} className={`flex items-center justify-between p-3 rounded-lg ${cfg.bg}`}>
              <div className="flex items-center gap-2">
                <cfg.icon className={`w-4 h-4 ${cfg.color}`} />
                <div>
                  <p className="text-sm text-foreground">{a.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {money((a.totalDebt - a.amountPaid))} restantes
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className={`text-xs font-semibold ${cfg.color}`}>
                  {a.diffDays < 0 ? `${Math.abs(a.diffDays)} dias atrasado` : `${a.diffDays} dias`}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {new Date(`${a.dueDate}T00:00:00`).toLocaleDateString("pt-BR")}
                </p>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export default function DividaPage() {
  const store = useFinanceStore();

  const donutData = useMemo(() => {
    const bankItems = store.banks.map(b => {
      const totalOwed = remainingBankDebt(b);
      const paid = b.installments
        .filter(inst => inst.status === "pago")
        .reduce((s, inst) => s + inst.installmentAmount, 0);
      return { name: b.name, value: totalOwed + paid, paid };
    });
    const creditorItems = store.creditors.map(c => ({
      name: c.name, value: c.totalDebt, paid: c.amountPaid,
    }));
    return [...bankItems, ...creditorItems].filter(d => d.value > 0);
  }, [store.banks, store.creditors]);

  // Credores por urgência: maior taxa de juros primeiro
  const sortedCreditors = useMemo(() => {
    return [...store.creditors].sort((a, b) => (b.interestRate ?? 0) - (a.interestRate ?? 0));
  }, [store.creditors]);

  return (
    <div className="page-container dv-page">
      <PageHeader title="Dívidas" description="O total em aberto, o plano de quitação e os pagamentos feitos." actions={<ExportXlsxButton />} />

      {/* 1. Total em aberto e o que compõe cada categoria */}
      <DebtOverview />

      {/* 2. Plano de quitação */}
      <DebtActionPlan />

      {/* 3. Acompanhamento */}
      <section className="dv-section" aria-labelledby="dv-tracking-title">
        <div className="dv-section-head"><h2 id="dv-tracking-title">Acompanhamento</h2><p>Como a dívida evolui e quanto de cada uma já foi pago.</p></div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
          <DebtTrackingChart />
          <DebtDonutChart data={donutData} />
        </div>
      </section>

      {/* 4. Credores: alertas, prioridade e cadastro */}
      <section className="dv-section" aria-labelledby="dv-creditors-title">
        <div className="dv-section-head"><h2 id="dv-creditors-title">Credores</h2><p>Maior taxa de juros primeiro. Cadastre e atualize os valores pagos aqui.</p></div>
        <DueDateAlerts creditors={store.creditors} />
        <CreditorWidget
          creditors={sortedCreditors}
          onAdd={store.addCreditor}
          onRemove={store.removeCreditor}
          onUpdate={store.updateCreditor}
        />
      </section>

      {/* 5. Histórico: só pagamentos de dívidas */}
      <PaymentHistory banks={store.banks} creditors={store.creditors} />
    </div>
  );
}
