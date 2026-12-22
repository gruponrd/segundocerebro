import { useLayoutEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigationType } from "react-router-dom";
import { Brain, Moon, Plus, Search, Sun } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/hooks/useAuth";
import { useFinanceStore } from "@/stores/financeStore";
import { openCommandMenu } from "@/lib/commandMenu";
import { openTransactionMenu } from "@/lib/transactionMenu";
import { isPreviewMode, isDesignPreview } from "@/lib/previewMode";
import { useTelegramActive } from "@/lib/integrationStatus";
import { SECTIONS, sectionFor, type AppSection } from "@/app/navigation";
import { SectionContext } from "@/app/sectionContext";
import { canChooseProposal, setProposal, useProposal } from "@/app/proposal";
import { LogoutButton } from "@/components/LogoutButton";
import { ExportXlsxButton } from "@/components/ExportXlsxButton";


function SectionHeader({ section }: { section: AppSection }) {
  const telegramActive = useTelegramActive();
  const tabs = (section.tabs ?? []).filter(tab => tab.when !== "telegram-active" || telegramActive);
  return <header className="sc-section-head">
    <h1>{section.label}</h1>
    {tabs.length > 1 && <nav className="sc-tabs" aria-label={`Seções de ${section.label}`}>
      {tabs.map(tab => <NavLink key={tab.path} to={tab.path} end={tab.path === section.path}>{tab.label}</NavLink>)}
    </nav>}
  </header>;
}

/** Presentation only: account providers, recovery and persistence stay in App. */
export function AppShell({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation();
  const navigation = useNavigationType();
  // Tela nova abre no topo; voltar no navegador e links com âncora mantêm a posição.
  useLayoutEffect(() => { if (navigation !== "POP" && !hash) document.documentElement.scrollTop = 0; }, [pathname, hash, navigation]);
  const { displayName } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const finance = useFinanceStore();
  const section = sectionFor(pathname);
  const framed = !!section.tabs;
  const initial = (displayName || "S").trim().slice(0, 1).toLocaleUpperCase("pt-BR");
  const proposal = useProposal();
  return <div className="sc-app">
    <a className="sc-skip" href="#workspace-content" onClick={event => { event.preventDefault(); document.getElementById("workspace-content")?.focus(); }}>Pular para o conteúdo</a>
    {proposal === "a" && <aside className="sc-sidebar">
      <Link className="sc-brand" to="/" aria-label="Segundo Cérebro, início"><Brain size={22} strokeWidth={1.6} aria-hidden /><span>Segundo Cérebro</span></Link>
      <nav aria-label="Navegação principal">
        {SECTIONS.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end={path === "/"}><Icon size={18} strokeWidth={1.7} aria-hidden />{label}</NavLink>)}
      </nav>
      <div className="sc-sidebar-foot">
        <span className="sc-account" title={displayName}><span className="sc-avatar" aria-hidden>{initial}</span><span className="sc-account-name">{displayName || "Minha conta"}</span></span>
        <LogoutButton iconOnly className="sc-icon-button" />
      </div>
    </aside>}

    <div className="sc-main">
      {isDesignPreview && <p className="sc-preview-banner">Prévia local com dados de exemplo. Nada é salvo na nuvem.</p>}
      <header className="sc-topbar">
        <Link className="sc-topbar-brand" to="/" aria-label="Segundo Cérebro, início"><Brain size={20} strokeWidth={1.6} aria-hidden /></Link>
        <span className="sc-topbar-title">{section.label}</span>
        {proposal === "b" && <>
          <Link className="sb-brand" to="/" aria-label="Segundo Cérebro, início"><Brain size={20} strokeWidth={1.6} aria-hidden /><span>Segundo Cérebro</span></Link>
          <nav className="sb-pillnav" aria-label="Navegação principal">
            {SECTIONS.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end={path === "/"}><Icon size={16} strokeWidth={1.8} aria-hidden />{label}</NavLink>)}
          </nav>
        </>}
        <div className="sc-actions">
          {canChooseProposal && <div className="sc-proposal-toggle" role="group" aria-label="Proposta visual">
            <button type="button" aria-pressed={proposal === "a"} onClick={() => setProposal("a")} title="Proposta A">A</button>
            <button type="button" aria-pressed={proposal === "b"} onClick={() => setProposal("b")} title="Proposta B">B</button>
          </div>}
          {pathname === "/" && <span className="sc-export"><ExportXlsxButton compact /></span>}
          <button type="button" className="sc-icon-button" onClick={toggleTheme} aria-label={theme === "light" ? "Usar tema escuro" : "Usar tema claro"} title={theme === "light" ? "Usar tema escuro" : "Usar tema claro"}>{theme === "light" ? <Moon size={17} aria-hidden /> : <Sun size={17} aria-hidden />}</button>
          <button type="button" className="sc-icon-button" onClick={openCommandMenu} aria-label="Buscar no aplicativo" title="Buscar (Ctrl K)"><Search size={17} aria-hidden /></button>
          <button type="button" className="sc-new-entry" onClick={openTransactionMenu} aria-label="Novo lançamento"><Plus size={17} aria-hidden /><span>Novo lançamento</span></button>
        </div>
      </header>
      <div className="sc-sync-status" role="status" aria-live="polite">
        {finance.syncStatus === "saving" && <span className="sc-sync-pill">{isPreviewMode ? "Salvando nesta prévia…" : "Salvando…"}</span>}
        {finance.syncStatus === "saved" && <span className="sc-sync-pill is-done">{isPreviewMode ? "Salvo neste navegador" : "Sincronizado"}</span>}
        {(finance.syncStatus === "error" || finance.syncStatus === "conflict") && <span role="alert">{finance.syncError} <button type="button" onClick={finance.syncStatus === "conflict" ? finance.retryCloudLoad : finance.retryCloudSave}>{finance.syncStatus === "conflict" ? "Recarregar dados da nuvem" : "Tentar novamente"}</button></span>}
      </div>
      <div id="workspace-content" tabIndex={-1} className="sc-content" data-section={section.id}>
        {framed && <SectionHeader section={section} />}
        <SectionContext.Provider value={framed}>{children}</SectionContext.Provider>
      </div>
    </div>

    <nav className="sc-tabbar" aria-label="Navegação principal">
      {SECTIONS.map(({ path, short, icon: Icon }) => <NavLink key={path} to={path} end={path === "/"}><Icon size={20} strokeWidth={1.7} aria-hidden /><span>{short}</span></NavLink>)}
    </nav>
  </div>;
}
