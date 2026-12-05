import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, ChevronRight, CreditCard, Plus, Wallet } from "lucide-react";
import { useFinanceStore } from "@/stores/financeStore";
import { money, monthNumber } from "@/lib/planningTools";
import { FINANCE_TERMS, cardAndLoanDebt, cardDebtByProfile, cardSpendingForMonth } from "@/lib/financeCalculations";
import { installmentPeriods } from "@/lib/installmentDates";
import { bankCategoryLabel, isInvestmentBank } from "@/lib/bankCategory";
import { calendarDate } from "@/lib/calendarDate";
import { CardPurchaseButton } from "@/components/CardPurchaseForm";
import { AddBankCard } from "@/components/AddBankCard";
import { BankLogo } from "@/components/BankLogo";
import { CardChip, Contactless } from "@/components/CardChip";
import { BankDetailSheet } from "@/components/BankDetailSheet";
import type { Bank } from "@/data/financialData";
import { cn } from "@/lib/utils";
import { cardColorFor } from "@/data/cardColors";
import "@/styles/pages/cards-preview.css";

/**
 * Página de Cartões. A página anterior continua em /cartoes?versao=anterior.
 * Referência: app financeiro escuro com cartões em cores suaves, filtros em pílula,
 * gráfico de linha com o mês em destaque e lista em painel claro.
 */

/* Cada cartão usa a cor escolhida em Detalhes (paleta ou código hex). "Todos" usa o verde da referência. */
const ALL_CARDS_ACCENT = "#c6f16d";
const INVESTMENT_ACCENT = "#b9b5ff";
/* Filtros por perfil da dívida, além de "Todos" e de cada cartão. */
const PROFILE_FILTERS: Record<string, string> = { "perfil:propria": FINANCE_TERMS.ownDebt.label, "perfil:investimento": FINANCE_TERMS.investmentDebt.label };
const INK_DARK = "#0b0d0a";

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Luminância relativa (WCAG) de uma cor #RRGGBB. */
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Texto sobre a cor: escuro ou branco, o que tiver mais contraste. */
const inkOn = (hex: string) => (luminance(hex) + 0.05) / (luminance(INK_DARK) + 0.05) >= 1.05 / (luminance(hex) + 0.05) ? INK_DARK : "#ffffff";
/** Destaque sobre o fundo escuro: cores muito escuras são clareadas mantendo o tom, para a linha e os filtros aparecerem. */
function lift(hex: string) {
  let [r, g, b] = rgb(hex);
  for (let i = 0; i < 8 && luminance(`#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`) < 0.18; i++) {
    r += (255 - r) * 0.18; g += (255 - g) * 0.18; b += (255 - b) * 0.18;
  }
  return `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function Money({ value, className }: { value: number; className?: string }) {
  const [int, dec] = Math.abs(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(",");
  return <span className={cn("cz-money", className)}>
    <span className="sr-only">{money(value)}</span>
    <span aria-hidden><small>{value < 0 ? "−" : ""}R$</small>{int}<small>,{dec}</small></span>
  </span>;
}

/** Curva monotônica (Fritsch–Carlson): suave e sem passar abaixo de zero entre dois pontos. */
function smoothPath(points: { x: number; y: number }[]) {
  if (points.length < 2) return "";
  const n = points.length;
  const dx = points.slice(1).map((p, i) => p.x - points[i].x);
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / dx[i]);
  const m = points.map((_, i) => i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${points[i].x + h},${points[i].y + m[i] * h} ${points[i + 1].x - h},${points[i + 1].y - m[i + 1] * h} ${points[i + 1].x},${points[i + 1].y}`;
  }
  return d;
}

function dayMonth(date: string) {
  const parsed = calendarDate(date);
  return parsed ? `${String(parsed.getUTCDate()).padStart(2, "0")}/${String(parsed.getUTCMonth() + 1).padStart(2, "0")}` : "";
}

type Period = { index: number; month: number; year: number };
const periodOf = (index: number): Period => ({ index, month: (index % 12) + 1, year: Math.floor(index / 12) });

export default function CartoesNovoPage() {
  const store = useFinanceStore();
  const banks = useMemo(() => store.banks.filter(bank => bank.status !== "cancelado"), [store.banks]);
  const tone = (bank: Bank) => cardColorFor(bank).hex;

  const reference = store.currentCashflow;
  const basePeriod = reference.year * 12 + monthNumber(reference.month) - 1;
  const [filter, setFilter] = useState<string>("todos");
  const [picked, setPicked] = useState<number | null>(null);
  const active = filter === "todos" ? banks
    : filter === "perfil:investimento" ? banks.filter(isInvestmentBank)
    : filter === "perfil:propria" ? banks.filter(bank => !isInvestmentBank(bank))
    : banks.filter(bank => bank.id === filter);
  const activeBank = filter === "todos" || PROFILE_FILTERS[filter] ? null : active[0] ?? null;
  const filterLabel = activeBank?.name ?? PROFILE_FILTERS[filter] ?? null;
  const accent = activeBank ? lift(tone(activeBank)) : filter === "perfil:investimento" ? INVESTMENT_ACCENT : ALL_CARDS_ACCENT;
  const hasInvestment = banks.some(isInvestmentBank);
  const byProfile = cardDebtByProfile(banks);
  const profileTotal = byProfile.own + byProfile.investment;
  const toggleFilter = (next: string) => setFilter(filter === next ? "todos" : next);

  /* Dois meses antes até cinco depois do mês de referência: as faturas pela regra de fechamento do dia 11. */
  const series = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const p = periodOf(basePeriod - 2 + i);
    return { ...p, value: cardSpendingForMonth(active, p.month, p.year) };
  }), [active, basePeriod]);
  const selected = series.find(item => item.index === (picked ?? basePeriod)) ?? series[2];
  const previous = series.find(item => item.index === selected.index - 1);
  const change = previous && previous.value > 0 ? (selected.value - previous.value) / previous.value : null;
  const peak = series.filter(item => item.index >= basePeriod).reduce((best, item) => item.value > best.value ? item : best, { ...periodOf(basePeriod), value: 0 });

  const installments = useMemo(() => active.flatMap(bank => bank.installments
    .filter(item => installmentPeriods(item.dueDate)?.reference === selected.index)
    .map(item => ({ bank, item })))
    .sort((a, b) => a.item.dueDate.localeCompare(b.item.dueDate)), [active, selected.index]);
  const unpaid = installments.filter(({ item }) => item.status !== "pago").reduce((sum, { item }) => sum + item.installmentAmount, 0);

  const limit = active.reduce((sum, bank) => sum + bank.limitTotal, 0);
  const used = active.reduce((sum, bank) => sum + bank.limitUsed, 0);
  const openDebt = cardAndLoanDebt(active);

  /* Gráfico */
  const W = 640, H = 200, padX = 24, top = 44, bottom = 28;
  const max = Math.max(1, ...series.map(item => item.value)) * 1.15;
  const points = series.map((item, i) => ({ x: padX + (i * (W - padX * 2)) / (series.length - 1), y: top + (1 - item.value / max) * (H - top - bottom) }));
  const line = smoothPath(points);
  const area = line && `${line} L${points[points.length - 1].x},${H - bottom} L${points[0].x},${H - bottom} Z`;
  const sel = points[series.indexOf(selected)];
  const monthLabel = (p: Period) => `${MONTHS_LONG[p.month - 1]}${p.year !== reference.year ? ` de ${p.year}` : ""}`;

  if (!banks.length) {
    return <div className="cz-page">
      <section className="cz-empty"><h2>Seus cartões começam aqui</h2><p>Cadastre um cartão para acompanhar faturas, limites e parcelas.</p><div className="cz-empty-add"><AddBankCard onAdd={store.addBank} /></div></section>
    </div>;
  }

  return <div className="cz-page" style={{ "--cz-accent": accent, "--cz-accent-ink": inkOn(accent) } as React.CSSProperties}>
    <section className="cz-hero" aria-labelledby="cz-total">
      <div>
        <p id="cz-total" className="cz-eyebrow">{FINANCE_TERMS.cardAndLoanDebt.label}{filterLabel ? ` · ${filterLabel}` : ""}</p>
        <Money value={openDebt} className="cz-total" />
        <p className="cz-sub">Limite usado {money(used)} de {money(limit)}</p>
        <div className="cz-split">
          <span className="cz-split-bar" aria-hidden>
            <i style={{ width: `${profileTotal > 0 ? (byProfile.own / profileTotal) * 100 : 100}%` }} />
            <b style={{ width: `${profileTotal > 0 ? (byProfile.investment / profileTotal) * 100 : 0}%` }} />
          </span>
          <div className="cz-split-rows" role="group" aria-label="Filtrar pelo perfil da dívida">
            <button type="button" aria-pressed={filter === "perfil:propria"} onClick={() => toggleFilter("perfil:propria")} title={FINANCE_TERMS.ownDebt.hint}><span className="cz-dot" aria-hidden />{FINANCE_TERMS.ownDebt.label}<strong>{money(byProfile.own)}</strong></button>
            <button type="button" aria-pressed={filter === "perfil:investimento"} onClick={() => toggleFilter("perfil:investimento")} title={FINANCE_TERMS.investmentDebt.hint}><span className="cz-dot is-investment" aria-hidden />{FINANCE_TERMS.investmentDebt.label}<strong>{money(byProfile.investment)}</strong></button>
          </div>
          {!hasInvestment && <p className="cz-split-hint">Para separar o que é investimento (como a mudança), abra Detalhes no cartão e escolha o perfil "Investimento parcelado".</p>}
        </div>
      </div>
      <div className="cz-actions">
        <CardPurchaseButton bankId={activeBank?.id}><Plus size={16} aria-hidden /> Nova compra</CardPurchaseButton>
        <Link to="/cartoes/dividas" className="cz-pill-link"><ArrowUpRight size={16} aria-hidden /> Plano de quitação</Link>
      </div>
    </section>

    <section className="cz-wallet" aria-label="Meus cartões">
      <div className="cz-row-head"><h2>Meus cartões</h2><span>{banks.length} {banks.length === 1 ? "cartão" : "cartões"}</span></div>
      <div className="cz-cards" role="list">
        {banks.map(bank => {
          const pct = bank.limitTotal > 0 ? Math.min(100, (bank.limitUsed / bank.limitTotal) * 100) : 0;
          const bill = cardSpendingForMonth([bank], selected.month, selected.year);
          return <div role="listitem" key={bank.id} className={cn("cz-card", filter === bank.id && "is-active")} style={{ "--cz-tone": tone(bank), "--cz-on": inkOn(tone(bank)) } as React.CSSProperties}>
            <button type="button" className="cz-card-body" onClick={() => { setFilter(filter === bank.id ? "todos" : bank.id); }} aria-pressed={filter === bank.id} aria-label={`${bank.name}: fatura de ${monthLabel(selected)} ${money(bill)}. ${filter === bank.id ? "Mostrar todos os cartões" : "Ver só este cartão"}`}>
              <span className="cz-card-top">
                {bank.logoDataUrl && <BankLogo bank={bank} size="sm" decorative className="cz-card-logo" />}
                <span className="cz-card-id"><span className="cz-card-name">{bank.name}</span><span className="cz-card-kind">{bankCategoryLabel(bank.category)}</span></span>
              </span>
              <span className="cz-card-mid">
                <CardChip className="cz-chip" />
                <Contactless className="cz-contactless" />
                {isInvestmentBank(bank) && <span className="cz-card-tag">Investimento</span>}
              </span>
              <span className="cz-card-foot">
                <span><small>Fatura de {MONTHS_SHORT[selected.month - 1]}</small><Money value={bill} /></span>
                <span className="cz-card-right"><small>Limite usado</small><strong>{pct.toFixed(0)}%</strong></span>
              </span>
              <span className="cz-card-meter" aria-hidden><i style={{ width: `${pct}%` }} /></span>
            </button>
            <button type="button" className="cz-card-open" onClick={() => store.setSelectedBank(bank)}>Detalhes</button>
          </div>;
        })}
        <div role="listitem" className="cz-card cz-card-add"><AddBankCard onAdd={store.addBank} /></div>
      </div>
    </section>

    <div className="cz-grid">
      <section className="cz-panel cz-analytics" aria-labelledby="cz-analytics-title">
        <div className="cz-row-head"><h2 id="cz-analytics-title">Faturas por mês</h2></div>
        <div className="cz-filters" role="group" aria-label="Filtrar por perfil ou cartão">
          <button type="button" aria-pressed={filter === "todos"} onClick={() => setFilter("todos")}>Todos</button>
          {hasInvestment && Object.entries(PROFILE_FILTERS).map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
          {banks.map(bank => <button type="button" key={bank.id} aria-pressed={filter === bank.id} onClick={() => setFilter(bank.id)}>{bank.name}</button>)}
        </div>
        <p className="cz-eyebrow">Fatura de {monthLabel(selected)}{filterLabel ? ` · ${filterLabel}` : ""}</p>
        <Money value={selected.value} className="cz-month-total" />

        <div className="cz-chart">
          <div className="cz-plot">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Faturas de ${monthLabel(series[0])} a ${monthLabel(series[series.length - 1])}: ${series.map(item => `${MONTHS_SHORT[item.month - 1]} ${money(item.value)}`).join(", ")}`}>
            <defs>
              <linearGradient id="cz-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--cz-accent)" stopOpacity="0.28" /><stop offset="1" stopColor="var(--cz-accent)" stopOpacity="0" /></linearGradient>
              <linearGradient id="cz-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--cz-accent)" stopOpacity="0.32" /><stop offset="1" stopColor="var(--cz-accent)" stopOpacity="0" /></linearGradient>
            </defs>
            {sel && <rect x={sel.x - 14} y={top - 6} width={28} height={H - bottom - top + 6} rx={14} fill="url(#cz-beam)" />}
            <path d={area} fill="url(#cz-area)" />
            <path d={line} fill="none" stroke="var(--cz-accent)" strokeWidth={2.5} strokeLinecap="round" />
            {sel && <>
              <circle cx={sel.x} cy={sel.y} r={7} fill="var(--cz-accent)" fillOpacity={0.25} />
              <circle cx={sel.x} cy={sel.y} r={4} fill="var(--cz-accent)" stroke="hsl(var(--background))" strokeWidth={2} />
            </>}
          </svg>
          {sel && <span className="cz-bubble" style={{ left: `${(sel.x / W) * 100}%`, top: `${(Math.max(0, sel.y - 34) / H) * 100}%` }}>{money(selected.value)}</span>}
          </div>
          <div className="cz-months">
            {series.map(item => <button type="button" key={item.index} aria-pressed={item.index === selected.index} onClick={() => setPicked(item.index)} className={cn(item.index === basePeriod && "is-now")}>{MONTHS_SHORT[item.month - 1]}</button>)}
          </div>
        </div>

      </section>

      <div className="cz-side">
        <div className="cz-tiles">
          <div className="cz-tile"><span className="cz-tile-icon" aria-hidden><Wallet size={18} /></span><Money value={Math.max(0, limit - used)} /><small>Limite disponível</small></div>
          <div className="cz-tile"><span className="cz-tile-icon is-alt" aria-hidden><CreditCard size={18} /></span><Money value={unpaid} /><small>Falta pagar em {MONTHS_SHORT[selected.month - 1]}</small></div>
        </div>


        {change !== null && Math.abs(change) >= 0.005 ? <Link to="/cartoes/dividas" className={cn("cz-insight", change < 0 && "is-good")}>
          <span>
            <strong>{change > 0 ? "+" : "−"}{Math.abs(change * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% {change > 0 ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownRight size={16} aria-hidden />}</strong>
            <small>A fatura de {MONTHS_LONG[selected.month - 1]} está {change > 0 ? "maior" : "menor"} que a de {MONTHS_LONG[(previous?.month ?? 1) - 1]}</small>
          </span>
          <ChevronRight size={18} aria-hidden />
        </Link> : peak.value > 0 && <button type="button" className="cz-insight" onClick={() => setPicked(peak.index)}>
          <span>
            <strong>{money(peak.value)}</strong>
            <small>Maior fatura dos próximos meses: {monthLabel(peak)}</small>
          </span>
          <ChevronRight size={18} aria-hidden />
        </button>}

      <section className="cz-sheet" aria-labelledby="cz-list-title">
        <span className="cz-grabber" aria-hidden />
        <div className="cz-row-head"><h2 id="cz-list-title">Parcelas de {MONTHS_LONG[selected.month - 1]}</h2><span>{installments.length} {installments.length === 1 ? "item" : "itens"}</span></div>
        {installments.length === 0 ? <p className="cz-none">Nenhuma parcela neste mês{filterLabel ? ` em ${filterLabel}` : ""}.</p> : <ul className="cz-list">
          {installments.map(({ bank, item }) => <li key={`${bank.id}-${item.id}`}>
            <button type="button" onClick={() => store.setSelectedBank(bank)}>
              <span className="cz-avatar" style={{ background: tone(bank), color: inkOn(tone(bank)) }} aria-hidden>{item.description.trim().slice(0, 1).toLocaleUpperCase("pt-BR") || "•"}</span>
              <span className="cz-item-text">
                <strong>{item.description}</strong>
                <small>{bank.name} · {item.totalInstallments > 1 ? `${item.currentInstallment}/${item.totalInstallments}` : "à vista"} · vence {dayMonth(item.dueDate)}</small>
              </span>
              <span className="cz-item-value">
                <strong>{money(item.installmentAmount)}</strong>
                <small className={cn("cz-status", `is-${item.status}`)}>{item.status === "pago" ? "Paga" : item.status === "atrasado" ? "Atrasada" : "A pagar"}</small>
              </span>
            </button>
          </li>)}
        </ul>}
      </section>
      </div>
    </div>

    <p className="cz-legacy"><Link to="/cartoes?versao=anterior">Abrir a página anterior de cartões</Link> (gasto no débito, logo e categoria do cartão)</p>

    <BankDetailSheet bank={store.selectedBank} open={!!store.selectedBank} onOpenChange={open => { if (!open) store.setSelectedBank(null); }} onUpdateInstallment={store.updateInstallment} onRemoveInstallment={store.removeInstallment} onAddInstallment={store.addInstallment} onUpdateBank={store.updateBank} onRemoveBank={store.removeBank} />
  </div>;
}
