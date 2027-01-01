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
const lifeKey = accountStorageKey("owner", "neuro-recovery-v1");
const current = { startDate: "2026-12-31", startTime: "13:40", defeatedBosses: [], bestStreakDays: 12, claimedCoins: [] };
const openGate = async () => { render(<PersonalModulesGate><p>Aplicação aberta</p></PersonalModulesGate>); expect(await screen.findByText("Aplicação aberta")).toBeInTheDocument(); };
const lifeGameHere = () => JSON.parse(localStorage.getItem(lifeKey)!);
it("num navegador com uma jornada antiga e recorde inflado, fica a jornada atual da conta, sem aviso", async () => {
  const stale = { startDate: "2026-09-19T03:00:00.000Z", defeatedBosses: [], bestStreakDays: 104, claimedCoins: [1, 3] };
  localStorage.setItem(lifeKey, JSON.stringify(stale));
  rows.set("neuro-recovery-v1", { data: current, revision: "v1" });
  await openGate();
  expect(lifeGameHere()).toEqual(current);
  expect(screen.queryByText(/Existem versões diferentes/)).not.toBeInTheDocument();
  expect(writes).not.toHaveBeenCalled();
  const backup = Object.keys(localStorage).find(key => key.startsWith("fin_lifegame_conflict_backup_owner_"))!;
  expect(JSON.parse(localStorage.getItem(backup)!)).toMatchObject({ local: stale, cloud: current });
});
it("um navegador que ficou aberto na jornada antiga aceita o reinício feito em outro, mesmo depois de gravar recorde sozinho", async () => {
  const shared = { startDate: "2026-12-18", startTime: "20:25", defeatedBosses: [], bestStreakDays: 12, claimedCoins: [1] };
  localStorage.setItem(lifeKey, JSON.stringify(shared));
  rows.set("neuro-recovery-v1", { data: shared, revision: "v1" });
  await openGate();
  const stopped = { startDate: null, defeatedBosses: [], bestStreakDays: 12, claimedCoins: [] };
  rows.set("neuro-recovery-v1", { data: stopped, revision: "v2" });
  writeAccountJson("owner", "neuro-recovery-v1", { ...shared, bestStreakDays: 13 });
  await waitFor(() => expect(lifeGameHere()).toEqual(stopped));
  expect(rows.get("neuro-recovery-v1")?.data).toEqual(stopped);
  expect(screen.queryByText(/Existem versões diferentes/)).not.toBeInTheDocument();
});
it("o reinício feito aqui vai para a conta quando o outro navegador só atualizou o recorde", async () => {
  const shared = { startDate: "2026-12-18", startTime: "20:25", defeatedBosses: [], bestStreakDays: 12, claimedCoins: [1] };
  localStorage.setItem(lifeKey, JSON.stringify(shared));
  rows.set("neuro-recovery-v1", { data: shared, revision: "v1" });
  await openGate();
  rows.set("neuro-recovery-v1", { data: { ...shared, bestStreakDays: 13 }, revision: "v2" });
  writeAccountJson("owner", "neuro-recovery-v1", current);
  await waitFor(() => expect(rows.get("neuro-recovery-v1")?.data).toEqual(current));
  expect(lifeGameHere()).toEqual(current);
  expect(screen.queryByText(/Existem versões diferentes/)).not.toBeInTheDocument();
});
it("quando não dá para saber qual vale, mantém as duas e oferece a escolha", async () => {
  const stopped = { startDate: null, defeatedBosses: [], bestStreakDays: 12, claimedCoins: [] };
  localStorage.setItem(lifeKey, JSON.stringify(stopped));
  rows.set("neuro-recovery-v1", { data: current, revision: "v1" });
  await openGate();
  expect(screen.getByText(/Existem versões diferentes em LifeGame/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Escolher a versão do LifeGame" })).toBeInTheDocument();
  expect(lifeGameHere()).toEqual(stopped);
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
