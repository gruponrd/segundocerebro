import { webcrypto } from "node:crypto";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { accountStorageKey } from "@/lib/accountStorage";
import { writeAccountJson } from "@/lib/accountStorage";

const { rows, writes } = vi.hoisted(() => ({ rows: new Map<string, { data: unknown; revision: string }>(), writes: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" }, loading: false }) }));
vi.mock("@/lib/previewMode", () => ({ isPreviewMode: false, isAccountPreview: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({
  select: () => ({ eq: () => ({ eq: (_field: string, key: string) => ({ maybeSingle: async () => ({ data: rows.get(key) ?? null, error: null }) }) }) }),
  insert: (payload: { module_key: string; data: unknown; revision: string }) => ({ select: () => ({ maybeSingle: async () => { writes(); rows.set(payload.module_key, payload); return { data: { revision: payload.revision }, error: null }; } }) }),
  update: (payload: { data: unknown; revision: string }) => ({ eq: () => ({ eq: (_field: string, key: string) => ({ eq: (_field2: string, revision: string) => ({ select: () => ({ maybeSingle: async () => { if (rows.get(key)?.revision !== revision) return { data: null, error: null }; writes(); rows.set(key, payload); return { data: { revision: payload.revision }, error: null }; } }) }) }) }) }),
}) } }));
import { PersonalModulesGate } from "./PersonalModulesGate";

beforeEach(() => { localStorage.clear(); rows.clear(); writes.mockReset(); Object.defineProperty(globalThis.crypto, "subtle", { value: webcrypto.subtle, configurable: true }); });
afterEach(cleanup);
it("recupera os módulos da conta antes de abrir a aplicação", async () => {
  rows.set("fin_wishes_v1", { data: [{ id: "one" }], revision: "v1" });
  render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>);
  expect(await screen.findByText("Aplicação aberta")).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem(accountStorageKey("owner", "fin_wishes_v1"))!)).toEqual([{ id: "one" }]);
  expect(writes).not.toHaveBeenCalled();
});
it("preserva versões divergentes e não grava na nuvem", async () => {
  const key = accountStorageKey("owner", "fin_wishes_v1");
  localStorage.setItem(key, '[{"id":"local"}]');
  rows.set("fin_wishes_v1", { data: [{ id: "cloud" }], revision: "v1" });
  render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>);
  await waitFor(() => expect(screen.getByText(/Existem versões diferentes em Desejos/)).toBeInTheDocument());
  expect(localStorage.getItem(key)).toBe('[{"id":"local"}]');
  expect(rows.get("fin_wishes_v1")?.data).toEqual([{ id: "cloud" }]);
  expect(writes).not.toHaveBeenCalled();
});
it("envia uma alteração da conta depois de estabelecer uma base comum", async () => {
  const key = accountStorageKey("owner", "fin_wishes_v1");
  localStorage.setItem(key, '[{"id":"one"}]');
  rows.set("fin_wishes_v1", { data: [{ id: "one" }], revision: "v1" });
  render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>);
  expect(await screen.findByText("Aplicação aberta")).toBeInTheDocument();
  writeAccountJson("owner", "fin_wishes_v1", [{ id: "one" }, { id: "two" }]);
  await waitFor(() => expect(rows.get("fin_wishes_v1")?.data).toEqual([{ id: "one" }, { id: "two" }]));
});
it("aplica no LifeGame aberto a versão mais nova salva em outro dispositivo, sem acusar conflito", async () => {
  const key = accountStorageKey("owner", "neuro-recovery-v1");
  const old = { startDate: "2026-12-08", startTime: "20:05", defeatedBosses: ["b1"], bestStreakDays: 9, claimedCoins: [1, 3, 7] };
  localStorage.setItem(key, JSON.stringify(old));
  rows.set("neuro-recovery-v1", { data: old, revision: "v1" });
  const seen: string[] = [];
  window.addEventListener("storage", event => { if (event.key === key) seen.push(localStorage.getItem(key)!); });
  render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>);
  expect(await screen.findByText("Aplicação aberta")).toBeInTheDocument();
  const newer = { startDate: "2026-12-18", startTime: "20:25", defeatedBosses: [], bestStreakDays: 10, claimedCoins: [] };
  rows.set("neuro-recovery-v1", { data: newer, revision: "v2" });
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(JSON.parse(localStorage.getItem(key)!)).toEqual(newer));
  expect(seen.length).toBeGreaterThan(0);
  expect(screen.queryByText(/Existem versões diferentes/)).not.toBeInTheDocument();
  expect(screen.queryByText(/versão mais nova/)).not.toBeInTheDocument();
  expect(writes).not.toHaveBeenCalled();
});
it("pede para recarregar um módulo aberto que não relê os dados, sem acusar conflito", async () => {
  const key = accountStorageKey("owner", "fin_wishes_v1");
  localStorage.setItem(key, '[{"id":"one"}]');
  rows.set("fin_wishes_v1", { data: [{ id: "one" }], revision: "v1" });
  render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>);
  expect(await screen.findByText("Aplicação aberta")).toBeInTheDocument();
  rows.set("fin_wishes_v1", { data: [{ id: "one" }, { id: "phone" }], revision: "v2" });
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(screen.getByText(/Há uma versão mais nova de Desejos/)).toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Recarregar para ver" })).toBeInTheDocument();
  expect(screen.queryByText(/Existem versões diferentes/)).not.toBeInTheDocument();
  expect(localStorage.getItem(key)).toBe('[{"id":"one"}]');
  expect(writes).not.toHaveBeenCalled();
});
