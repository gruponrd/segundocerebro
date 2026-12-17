import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { lazy, Suspense } from "react";
import { FinanceProvider, useFinanceStore } from "@/stores/financeStore";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

import { ThemeProvider } from "@/hooks/use-theme";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { AppShell } from "@/components/AppShell";
import InicioBPage from "@/pages/InicioB";
import { useProposal } from "@/app/proposal";
import { LEGACY_ROUTES } from "@/app/navigation";
import { CommandCenter } from "@/components/CommandCenter";
import { ExpenseFAB } from "@/components/ExpenseFAB";
import { MigratedModulesGate } from "@/components/MigratedModulesGate";
import { RouteRecovery } from "@/components/RouteRecovery";
import { isDesignPreview } from "@/lib/previewMode";
import { AccountWorkspace } from "@/components/AccountWorkspace";
import { WorkspaceMotion } from "@/components/WorkspaceMotion";
import { PersonalModulesGate } from "@/components/PersonalModulesGate";
const MaisPage = lazy(() => import("./pages/Mais"));
const IntegracoesPage = lazy(() => import("./pages/Integracoes"));
const CarreiraPage = lazy(() => import("./pages/Carreira"));
const SimuladorPage = lazy(() => import("./pages/Simulador"));
const GoalsPage = lazy(() => import("./pages/Goals"));
const ConsultorPage = lazy(() => import("./pages/Consultor"));
const RendaPage = lazy(() => import("./pages/Renda"));
const FaturamentoPage = lazy(() => import("./pages/Faturamento"));
const DividaPage = lazy(() => import("./pages/Divida"));
const CartoesNovoPage = lazy(() => import("./pages/CartoesNovo"));
/* Início da proposta A: só aparece na prévia de design. */
const InicioPage = lazy(() => import("./pages/Inicio"));
const AnalysisPreview = lazy(() => import("./pages/analysis-preview/AnalysisPreview"));
const LifeGamePage = lazy(() => import("./pages/LifeGame"));
const LifeGameMissions = lazy(() => import("./pages/lifegame/LifeGameMissions"));
const BetFreeTrail = lazy(() => import("./pages/lifegame/BetFreeTrail"));
const DesejosPage = lazy(() => import("./pages/Desejos"));
const AuthPage = lazy(() => import("./pages/Auth"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

function HomeRoute() {
  return useProposal() === "b" ? <InicioBPage /> : <InicioPage />;
}

/** Rotas antigas viram as novas, mantendo busca e âncora (ex.: /fluxo#vencimentos). */
function LegacyRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: to, search, hash }} />;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const finance = useFinanceStore();

  if (loading) {
    return (
      <WorkspaceLoading/>
    );
  }

  if (!user) {
    return (
      <BrowserRouter>
        <RouteRecovery>
        <Suspense fallback={<WorkspaceLoading message="Abrindo a página…"/>}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<AuthPage />} />
        </Routes>
        </Suspense>
        </RouteRecovery>
        <Toaster />
        <Sonner />
      </BrowserRouter>
    );
  }

  if (finance.localRecoveryAvailable) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
          <h1 className="text-xl font-semibold">Duas versões dos seus dados</h1>
          <p className="text-sm text-muted-foreground">A cópia neste dispositivo está diferente da versão na nuvem. Escolha qual versão usar antes de continuar.</p>
          <div className="flex flex-wrap gap-3">
            <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={finance.useLocalRecovery}>Usar cópia deste dispositivo</button>
            <button className="rounded-lg border border-border px-4 py-2" onClick={finance.useCloudRecovery}>Usar versão da nuvem</button>
          </div>
          <p className="text-xs text-muted-foreground">Ao escolher a cópia local, ela será salva na nuvem. A outra versão poderá ser substituída.</p>
        </div>
      </main>
    );
  }

  if (finance.cloudLoading || !finance.cloudReady) {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6">
        {finance.syncError ? (
          <>
            <p role="alert" className="text-sm text-destructive">{finance.syncError}</p>
            <button className="rounded-lg border border-border px-4 py-2" onClick={finance.retryCloudLoad}>Tentar novamente</button>
          </>
        ) : (
          <>
            <WorkspaceLoading compact message="Carregando seus dados financeiros…"/>
          </>
        )}
      </main>
    );
  }

  return (
    <BrowserRouter>
      <AppShell>
      <CommandCenter />
      <ExpenseFAB />
        <WorkspaceMotion>
        <RouteRecovery>
        <Suspense fallback={<div className="workspace-route-loading"><WorkspaceLoading compact message="Abrindo a seção…"/></div>}>
          <Routes>
            {isDesignPreview && <Route path="/acesso" element={<AuthPage />} />}
            <Route path="/" element={<HomeRoute />} />
            <Route path="/lancamentos" element={<AnalysisPreview />} />
            <Route path="/lancamentos/renda" element={<RendaPage />} />
            <Route path="/faturamento" element={<FaturamentoPage />} />
            <Route path="/cartoes" element={<CartoesNovoPage />} />
            <Route path="/cartoes/dividas" element={<DividaPage />} />
            <Route path="/planos" element={<GoalsPage />} />
            <Route path="/planos/consultor" element={<ConsultorPage />} />
            <Route path="/planos/desejos" element={<DesejosPage />} />
            <Route path="/planos/carreira" element={<CarreiraPage />} />
            <Route path="/planos/simulador" element={<SimuladorPage />} />
            <Route path="/lifegame" element={<LifeGameMissions key={user.id} userId={user.id} />} />
            <Route path="/lifegame/jornada" element={<LifeGamePage />} />
            <Route path="/lifegame/trilha" element={<BetFreeTrail key={user.id} />} />
            <Route path="/mais" element={<MaisPage />} />
            <Route path="/mais/integracoes" element={<IntegracoesPage />} />
            {Object.entries(LEGACY_ROUTES).map(([from, to]) => <Route key={from} path={from} element={<LegacyRedirect to={to} />} />)}
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </RouteRecovery>
        </WorkspaceMotion>
      <Toaster />
      <Sonner />
      </AppShell>
    </BrowserRouter>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <AuthProvider>
          <AccountWorkspace>
          <MigratedModulesGate>
          {/* Dados financeiros e módulos pessoais carregam em paralelo; a interface espera os dois. */}
          <FinanceProvider>
          <PersonalModulesGate>
            <AppRoutes />
          </PersonalModulesGate>
          </FinanceProvider>
          </MigratedModulesGate>
          </AccountWorkspace>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
