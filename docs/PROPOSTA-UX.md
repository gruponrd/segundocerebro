# Proposta de UX/UI — dezembro de 2026

Status: só no preview local (`npm run dev:design`, http://127.0.0.1:8094). Branch `proposta-ux`, sem commit, push, deploy ou migração. Nenhum dado salvo foi alterado.

## Menu

| Antes (10 abas) | Agora (6) | Rotas |
| --- | --- | --- |
| Visão geral | Início | `/` |
| Fluxo de caixa, Renda | Lançamentos | `/lancamentos`, `/lancamentos/renda` |
| Carteira, Dívidas | Cartões e dívidas | `/cartoes`, `/cartoes/dividas` |
| Objetivos, Desejos, transição de carreira, "E se…?" | Planos | `/planos`, `/planos/desejos`, `/planos/carreira`, `/planos/simulador` |
| LifeGame | LifeGame (intacto) | `/lifegame`, `/lifegame/jornada` |
| Ferramentas, Integrações | Mais | `/mais`, `/mais/integracoes` |

As rotas antigas (`/fluxo`, `/renda`, `/carteira`, `/divida`, `/objetivos`, `/desejos`, `/ferramentas`, `/integracoes`) redirecionam mantendo `?` e `#`. No celular, uma barra de abas inferior substitui as 10 abas roláveis. Integrações só aparece como aba de Mais quando o Telegram está ativo; enquanto isso, Mais mostra uma linha com o status.

## Números com um só nome

Definições em `src/lib/financeCalculations.ts` (`FINANCE_TERMS`), usadas pela store e por todas as telas:

- **Renda do mês**: entradas lançadas no Fluxo para o mês, recebidas ou não.
- **Saídas do mês**: despesas lançadas + parcelas cujo mês de referência é este (regra do dia 11).
- **Sobra prevista**: Renda do mês − Saídas do mês. Previsão, não saldo no banco.
- **Dívida total**: parcelas em aberto de cartões e empréstimos + saldo com credores.

Números diferentes que são legítimos ganharam nomes próprios: **Renda fixa cadastrada** (fontes de renda, em Renda), **Em cartões e empréstimos** (Carteira), **Saldo das pendências** (a receber − a pagar, no plano de quitação), **Sobra no cenário** (transição de carreira). A Renda não calcula mais "sobra" misturando renda fixa com saídas do mês.

Também: a lista de pendências do Início inclui faturas atrasadas de meses anteriores (como no Fluxo); o cronograma mostra a data real de vencimento e avisa quando ela conta no mês anterior; Dívidas lia datas como UTC (podia mostrar um dia antes) e foi corrigido; Desejos apontava para uma tela "Configurações" que não existe — a margem de segurança agora é editável em Mais.

## Sistema visual

- Dois arquivos globais: `src/styles/tokens.css` (cores, fontes, raios, espaços) e `src/styles/app.css`. Saíram 16 folhas sobrepostas, incluindo a camada laranja.
- Fundo preto puro, painéis grafite, azul para ação (#3D7BFF), verde para entradas, coral para saídas.
- Tipografia: Instrument Sans (títulos e números grandes) + Roboto (texto e tabelas).
- Sem caixas de ícone, brilhos, degradês, ondas animadas ou rótulos em caixa alta espaçada.
- O elemento de destaque é a Sobra prevista no Início, com as barras de renda e saídas logo abaixo.
- Menos ressalvas: definições em um "?" ao lado do número; parágrafos longos encurtados.
- LifeGame não foi editado: herda os novos tokens.

## Removido

Tela Rotina e `components/routine/*` (os dados de rotina continuam sincronizados), AppNav, MobileNav, NavLink, BrainInsightsPanel, BudgetRuleWidget, Coin3D, SpendingChart, MonthlyCashflowChart, WorkspaceHeader, MobileNotificationsCard, CareerAssistant, `lib/cashflowPeriods`, painel antigo do Início (Index, HeroChart, DashboardHeader, DashboardOverview, SurplusForecastCard, QuickTools, FinancialHealthScore duplicado, BalanceProjectionChart duplicado), Fluxo alternativo `?visual=proposta`, 34 componentes `ui/*` sem uso, propostas HTML antigas, `allowedHosts` do trycloudflare. Blocos duplicados: "Tempo até a quitação" em horas, "Meus Sonhos" na Renda, "Radar de pendências" em Ferramentas. `data/financialData.ts` ficou: seus tipos são usados em todo o app.

## Carregamento

Os módulos pessoais (Desejos, Dream Board, LifeGame, Rotina, datas de pagamento) eram conferidos um por vez e só depois os dados financeiros começavam a carregar. Agora os cinco módulos são conferidos ao mesmo tempo na abertura e os dados financeiros carregam em paralelo. A prévia de design não usa o Supabase, então o ganho real precisa ser medido no app com a conta.

## Proposta B — grade de cards (dezembro de 2026)

Alternável com a A pelo seletor "A / B" no topo da prévia (ou `?proposta=a` / `?proposta=b`). Só aparece no modo de design; fora dele o app segue na A. Arquivos: `src/styles/proposal-b.css` (tudo sob `[data-proposal="b"]`), `src/pages/InicioB.tsx`, `src/app/proposal.ts`.

Referências: buscas "financial dashboard ux" e "personal finance app dark ui mobile" no Pinterest. Padrões aproveitados: grade "bento" com cards de tamanhos variados e cantos de 22 px; menu em pílulas no topo; números grandes com R$ e centavos menores; rosca de gastos por categoria; barras de renda x saídas por mês; um card de destaque colorido com uma dica; no celular, barra de abas flutuante.

- Fontes: Sora (números e títulos) + Plus Jakarta Sans (texto).
- Cores: as mesmas regras (preto puro, azul de ação, verde/coral). Azul também no card de dica e no brilho do card principal. Categorias da rosca com paleta validada para fundo escuro (#338ced, #e76624, #00a888, #d28e05, #e24d8b, #9887ef).
- Início B: resultado do mês com evolução de 6 meses; Renda do mês, Saídas do mês e Dívida total com variação contra o mês anterior; dica do mês; entradas e saídas por mês; para onde vai o dinheiro; falta pagar; cartões com limite usado; saúde financeira (medidor); objetivos; próximos meses; relatórios. Todos os números usam as mesmas definições da A.

Na A, o topo do Início ficou simétrico (resultado do mês e dívida com a mesma altura) e a saúde financeira ganhou card próprio ao lado de "Falta pagar".
