import { ArrowLeftRight, CreditCard, Ellipsis, Gamepad2, House, Target, TrendingUp, type LucideIcon } from "lucide-react";

export interface SectionTab { path: string; label: string; /** Mostrado só quando a condição for atendida (ex.: integração ativa). */ when?: "telegram-active" }
export interface AppSection { id: string; path: string; label: string; short: string; icon: LucideIcon; description: string; tabs?: SectionTab[] }

/** Fonte única do menu: barra lateral, abas do celular, busca e títulos de página. */
export const SECTIONS: AppSection[] = [
  { id: "inicio", path: "/", label: "Início", short: "Início", icon: House, description: "Resumo do mês" },
  { id: "lancamentos", path: "/lancamentos", label: "Lançamentos", short: "Fluxo", icon: ArrowLeftRight, description: "Entradas, saídas, vencimentos e renda fixa",
    tabs: [{ path: "/lancamentos", label: "Fluxo do mês" }, { path: "/lancamentos/renda", label: "Renda fixa" }] },
  { id: "faturamento", path: "/faturamento", label: "Faturamento", short: "Meta", icon: TrendingUp, description: "Meta de faturamento do ano" },
  { id: "cartoes", path: "/cartoes", label: "Cartões e dívidas", short: "Cartões", icon: CreditCard, description: "Cartões, parcelas, credores e plano de quitação",
    tabs: [{ path: "/cartoes", label: "Cartões" }, { path: "/cartoes/dividas", label: "Dívidas" }] },
  { id: "planos", path: "/planos", label: "Planos", short: "Planos", icon: Target, description: "Objetivos, consultor, desejos e simulações",
    tabs: [{ path: "/planos", label: "Objetivos" }, { path: "/planos/consultor", label: "Consultor" }, { path: "/planos/desejos", label: "Desejos" }, { path: "/planos/carreira", label: "Mudança de trabalho" }, { path: "/planos/simulador", label: "E se…?" }] },
  { id: "lifegame", path: "/lifegame", label: "LifeGame", short: "LifeGame", icon: Gamepad2, description: "Jornada e trilha",
    tabs: [{ path: "/lifegame/jornada", label: "Minha jornada" }, { path: "/lifegame/trilha", label: "Trilha sem apostas" }] },
  { id: "mais", path: "/mais", label: "Mais", short: "Mais", icon: Ellipsis, description: "Backup, importação e preferências",
    tabs: [{ path: "/mais", label: "Dados e preferências" }, { path: "/mais/integracoes", label: "Integrações", when: "telegram-active" }] },
];

export function sectionFor(pathname: string): AppSection {
  if (pathname === "/") return SECTIONS[0];
  return SECTIONS.slice(1).find(section => pathname === section.path || pathname.startsWith(`${section.path}/`)) ?? SECTIONS[0];
}

/** Rotas antigas continuam funcionando (favoritos, links do Telegram, histórico). */
export const LEGACY_ROUTES: Record<string, string> = {
  "/fluxo": "/lancamentos",
  "/analise-preview": "/lancamentos",
  "/renda": "/lancamentos/renda",
  "/carteira": "/cartoes",
  "/divida": "/cartoes/dividas",
  "/objetivos": "/planos",
  "/desejos": "/planos/desejos",
  "/ferramentas": "/mais",
  "/integracoes": "/mais/integracoes",
  "/lifegame-preview": "/lifegame",
};
