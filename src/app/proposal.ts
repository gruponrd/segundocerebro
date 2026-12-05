import { useSyncExternalStore } from "react";
import { isDesignPreview } from "@/lib/previewMode";

/**
 * Proposta visual. "b" (grade de cards, menu em pílulas) é a interface oficial.
 * "a" (painel sóbrio com menu lateral) continua só na prévia de design, para comparação.
 */
export type Proposal = "a" | "b";
const KEY = "sc_proposal";
const listeners = new Set<() => void>();

/** O seletor A/B aparece só na prévia de design (`npm run dev:design`). */
export const canChooseProposal = isDesignPreview;

function initial(): Proposal {
  if (!canChooseProposal) return "b";
  try {
    const param = new URLSearchParams(window.location.search).get("proposta");
    if (param === "a" || param === "b") { localStorage.setItem(KEY, param); return param; }
    const stored = localStorage.getItem(KEY);
    if (stored === "a" || stored === "b") return stored;
  } catch { /* armazenamento indisponível */ }
  return "b";
}

let current: Proposal = typeof window === "undefined" ? "b" : initial();
const apply = () => { if (typeof document !== "undefined") document.documentElement.dataset.proposal = current; };
apply();

export function setProposal(next: Proposal) {
  if (!canChooseProposal) return;
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* ignora */ }
  apply();
  listeners.forEach(listener => listener());
}

export function useProposal(): Proposal {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => current, () => current);
}
