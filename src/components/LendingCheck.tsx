import { useState } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/planningTools";
import { assessLoan, type BorrowerIncome, type LoanCollateral, type LoanPurpose } from "@/lib/lending";
import { cn } from "@/lib/utils";

interface LendingCheckProps {
  income: number;
  reserveSaved: number;
  reserveMinimum: number;
  monthlyCost: number;
  openDebt: number;
  hourly: number;
}

const COLLATERAL: { value: LoanCollateral; label: string }[] = [
  { value: "nenhuma", label: "Não" },
  { value: "bem", label: "Sim, um bem" },
];
const INCOME: { value: BorrowerIncome; label: string }[] = [
  { value: "fixa", label: "Renda certa" },
  { value: "incerta", label: "Renda incerta" },
  { value: "nenhuma", label: "Sem renda" },
];
const PURPOSE: { value: LoanPurpose; label: string }[] = [
  { value: "oficio", label: "Ganhar com o que sabe" },
  { value: "novo", label: "Negócio novo" },
  { value: "consumo", label: "Gastos e contas" },
];

const parse = (value: string) => {
  const number = Number(value.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(number) ? number : 0;
};

function Segment<T extends string>({ legend, options, value, onChange }: { legend: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return <fieldset className="sc-field">
    <legend>{legend}</legend>
    <div className={cn("cs-segment", options.length === 2 && "is-two")}>
      {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </fieldset>;
}

/* Antes de emprestar: os critérios de Mathon aplicados ao empréstimo que a pessoa pensa em fazer. Nada é salvo. */
export function LendingCheck({ income, reserveSaved, reserveMinimum, monthlyCost, openDebt, hourly }: LendingCheckProps) {
  const [amount, setAmount] = useState("");
  const [collateral, setCollateral] = useState<LoanCollateral>("nenhuma");
  const [collateralValue, setCollateralValue] = useState("");
  const [borrowerIncome, setBorrowerIncome] = useState<BorrowerIncome>("fixa");
  const [purpose, setPurpose] = useState<LoanPurpose>("oficio");
  const [term, setTerm] = useState("");
  const [rate, setRate] = useState("");

  const result = assessLoan({
    amount: parse(amount), collateral, collateralValue: parse(collateralValue), borrowerIncome, purpose,
    termMonths: parse(term), monthlyRate: parse(rate), income, reserveSaved, reserveMinimum, monthlyCost, openDebt, hourly,
  });
  const termMonths = Math.floor(parse(term));

  return <section className="sc-panel" aria-labelledby="cs-lend-title">
    <div className="sc-panel-head"><div><h2 id="cs-lend-title">Antes de emprestar</h2><p>Alguém pediu dinheiro emprestado? Responda como Mathon, o agiota da Babilônia, perguntaria. Nada aqui é salvo.</p></div></div>
    <form className="cs-form cs-lend-form" onSubmit={event => event.preventDefault()}>
      <label className="sc-field">Quanto a pessoa pediu (R$)<Input inputMode="decimal" value={amount} placeholder="Ex.: 1000" onChange={event => setAmount(event.target.value)} /></label>
      <Segment<LoanCollateral> legend="Ela oferece uma garantia?" options={COLLATERAL} value={collateral} onChange={setCollateral} />
      {collateral === "bem" && <label className="sc-field">Quanto vale o bem (R$)<Input inputMode="decimal" value={collateralValue} placeholder="Ex.: 1500" onChange={event => setCollateralValue(event.target.value)} /></label>}
      <Segment<BorrowerIncome> legend="Como ela vai pagar?" options={INCOME} value={borrowerIncome} onChange={setBorrowerIncome} />
      <Segment<LoanPurpose> legend="Para que é o dinheiro?" options={PURPOSE} value={purpose} onChange={setPurpose} />
      <div className="cs-lend-row">
        <label className="sc-field">Em quantos meses<Input inputMode="numeric" value={term} placeholder="Ex.: 5" onChange={event => setTerm(event.target.value)} /></label>
        <label className="sc-field">Juros ao mês (%)<Input inputMode="decimal" value={rate} placeholder="Opcional" onChange={event => setRate(event.target.value)} /></label>
      </div>
    </form>

    {result ? <div className={cn("cs-lend-result", `is-${result.verdict}`)} aria-live="polite">
      <p className="cs-lend-verdict">{result.verdict === "seguro" ? <Check size={18} aria-hidden /> : result.verdict === "cuidado" ? <AlertTriangle size={18} aria-hidden /> : <X size={18} aria-hidden />}{result.headline}</p>
      <p className="cs-lend-summary">{result.summary}</p>
      <dl className="cs-need-facts cs-lend-facts">
        {result.installment !== null && <div><dt>Parcela</dt><dd>{termMonths}× {money(result.installment)}</dd></div>}
        {result.totalBack !== null && <div><dt>Volta para você</dt><dd>{money(result.totalBack)}{result.interest ? ` (+ ${money(result.interest)})` : ""}</dd></div>}
        {result.tenths !== null && <div><dt>Equivale a</dt><dd>{result.tenths.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} {result.tenths < 2 ? "mês" : "meses"} do seu décimo</dd></div>}
        {result.hours !== null && <div><dt>Em horas de trabalho</dt><dd>{result.hours.toLocaleString("pt-BR")} h</dd></div>}
      </dl>
      <ul className="cs-lend-points">
        {result.points.map(point => <li key={point.id} className={`is-${point.tone}`}>
          <strong>{point.title}</strong>
          <span>{point.text}</span>
        </li>)}
      </ul>
    </div> : <p className="cs-empty">Informe o valor para ver o que Mathon diria.</p>}
    <p className="sc-note">Na caixa de Mathon: com um bem que cobre a dívida, o empréstimo é seguro; com quem tem trabalho e renda, costuma voltar; só com esperança, costuma se perder.</p>
  </section>;
}
