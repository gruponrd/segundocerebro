import { useSyncExternalStore } from "react";
import type { AdvisorMode } from "@/lib/advisor";

/*
 * Modo do Consultor escolhido pela pessoa. É uma preferência de tela, guardada neste aparelho:
 * não altera dados financeiros nem a sincronização.
 */
const KEY = "sc_advisor_mode";
const listeners = new Set<() => void>();

function read(): AdvisorMode {
  try { return localStorage.getItem(KEY) === "dabasir" ? "dabasir" : "padrao"; } catch { return "padrao"; }
}

let current: AdvisorMode = typeof window === "undefined" ? "padrao" : read();

export function setAdvisorMode(next: AdvisorMode) {
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* armazenamento indisponível */ }
  listeners.forEach(listener => listener());
}

export function useAdvisorMode(): AdvisorMode {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => current, () => current);
}
