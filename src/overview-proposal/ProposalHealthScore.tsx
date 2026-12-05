import { useFinanceStore } from "@/stores/financeStore";
import { Shield } from "lucide-react";
import { HEALTH_STAGES, useHealthScore } from "./healthScore";


function gaugePoint(value: number) {
  const angle = Math.PI * (1 - value / 100);
  return { x: 120 + 92 * Math.cos(angle), y: 112 - 92 * Math.sin(angle) };
}

export function ProposalHealthScore() {
  const store = useFinanceStore();
  const { score, tips, hasRecords } = useHealthScore();
  if (!hasRecords) return <div className="sc-health"><h3>Saúde financeira</h3><p>Cadastre sua renda e seus lançamentos para calcular o indicador.</p></div>;
  const stageIndex = score < 40 ? 0 : score < 70 ? 1 : 2;
  const health = HEALTH_STAGES[stageIndex];
  const marker = gaugePoint(score);
  return <div className="sc-health">
    <div className="sc-health-gauge" role="meter" aria-label="Score de saúde financeira" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-valuetext={`${score} de 100 · ${health.label}`}>
      <svg viewBox="0 0 240 150" aria-hidden="true">{HEALTH_STAGES.map((stage, index) => { const start = gaugePoint(stage.start + 2), end = gaugePoint(stage.end - 2); return <path key={stage.label} d={`M ${start.x} ${start.y} A 92 92 0 0 1 ${end.x} ${end.y}`} fill="none" stroke={stage.color} strokeWidth="13" strokeLinecap="round" opacity={index === stageIndex ? 1 : .6} />; })}<circle cx={marker.x} cy={marker.y} r="7" className="sc-health-marker" strokeWidth="3" /><text x="120" y="108" textAnchor="middle" className="sc-health-score" fontSize="46" fontWeight="600">{score}</text><text x="120" y="132" textAnchor="middle" className="sc-health-scale" fontSize="14">de 100</text></svg>
    </div>
    <div className="sc-health-copy"><h3><Shield size={14} />Saúde financeira</h3><strong style={{ color: health.color }}>{health.label}</strong><p>Indicador do app para {store.currentCashflow.month.toLocaleLowerCase("pt-BR")}</p><p className="sc-note">{tips[0] || "Combina saldo, dívida, credores, objetivos e potencial de economia."}</p></div>
    <ul aria-label="Faixas do score" className="sc-health-stages">{HEALTH_STAGES.map((stage, index) => <li key={stage.label} aria-current={index === stageIndex ? "step" : undefined}><i style={{ background: stage.color }} /><span>{stage.label}</span><small>{stage.range}</small></li>)}</ul>
  </div>;
}
