import { useId } from "react";
import type { BankProfile } from "@/data/financialData";

/** Perfil da dívida: separa o que é dívida própria do que é investimento pago em parcelas (ex.: mudança, reforma). */
export function BankProfileField({ value = "propria", onChange }: { value?: BankProfile; onChange: (profile: BankProfile) => void }) {
  const id = useId();
  const hintId = useId();
  return <div className="space-y-1">
    <label htmlFor={id} className="block text-xs text-muted-foreground">Perfil da dívida</label>
    <select id={id} aria-describedby={hintId} value={value} onChange={event => { if (event.target.value === "propria" || event.target.value === "investimento") onChange(event.target.value); }} className="h-10 w-full rounded-md border border-input bg-secondary px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <option value="propria">Dívida própria</option><option value="investimento">Investimento parcelado</option>
    </select>
    <p id={hintId} className="text-[11px] text-muted-foreground">Investimento parcelado: gastos planejados pagos em parcelas, como mudança ou reforma.</p>
  </div>;
}
