import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { PageHeader } from "@/components/PageHeader";
import { AccountBackup } from "@/components/AccountBackup";
import { StatementImport } from "@/components/StatementImport";
import { LogoutButton } from "@/components/LogoutButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/planningTools";
import { useTelegramActive } from "@/lib/integrationStatus";

function SafetyMarginField() {
  const store = useFinanceStore();
  const [value, setValue] = useState(String(store.safetyMargin || ""));
  const [message, setMessage] = useState("");
  const parsed = Number(value.replace(",", "."));
  const valid = value.trim() === "" || (Number.isFinite(parsed) && parsed >= 0);
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    store.setSafetyMargin(value.trim() === "" ? 0 : Math.round(parsed * 100) / 100);
    setMessage("Margem salva.");
  };
  return <form className="sc-inline-form" onSubmit={save}>
    <label className="sc-field"><span>Margem de segurança</span>
      <Input inputMode="decimal" value={value} onChange={e => { setValue(e.target.value); setMessage(""); }} aria-invalid={!valid} aria-describedby="margin-hint" placeholder="0,00" />
    </label>
    <Button type="submit" variant="outline" disabled={!valid || !store.cloudReady}>Salvar</Button>
    <p id="margin-hint" className="sc-note">{!valid ? "Informe um valor igual ou maior que zero." : message || `Valor que você quer manter sempre livre. Usado em Desejos e no E se…? Atual: ${money(store.safetyMargin)}.`}</p>
  </form>;
}

export default function MaisPage() {
  const telegramActive = useTelegramActive();
  return (
    <div className="page-container sc-stack">
      <PageHeader title="Dados e preferências" description="Cópia dos seus dados, importação de extratos e ajustes da conta." />
      <AccountBackup />
      <StatementImport />
      <section className="sc-panel" aria-labelledby="prefs-title">
        <div className="sc-panel-head"><div><h2 id="prefs-title">Preferências</h2></div></div>
        <SafetyMarginField />
      </section>
      <section className="sc-panel sc-list-panel" aria-label="Conta e integrações">
        <Link to="/mais/integracoes" className="sc-list-row">
          <span><strong>Telegram</strong><small>{telegramActive ? "Ativo. Registre lançamentos pelo bot." : "Não ativo. Veja o status da conexão."}</small></span>
          <ArrowRight size={16} aria-hidden />
        </Link>
        <div className="sc-list-row"><span><strong>Sair da conta</strong><small>Encerra a sessão neste aparelho.</small></span><LogoutButton /></div>
      </section>
    </div>
  );
}
