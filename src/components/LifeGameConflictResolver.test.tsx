import { webcrypto } from "node:crypto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { accountStorageKey } from "@/lib/accountStorage";

const { cloud, saved, mutate } = vi.hoisted(() => ({ cloud: { data: { startDate: "2026-12-31", startTime: "13:40", defeatedBosses: ["b2"], bestStreakDays: 12, claimedCoins: [3] }, revision: "original" }, saved: vi.fn(), mutate: { conflict: false } }));
vi.mock("@/lib/previewMode", () => ({ isAccountPreview: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) }, from: () => ({
  select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: cloud, error: null }) }) }) }),
  update: (value: unknown) => ({ eq: () => ({ eq: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => { if (mutate.conflict) return { data: null, error: null }; saved(value); return { data: { revision: "new" }, error: null }; } }) }) }) }) }),
}) } }));
import { LifeGameConflictResolver } from "./LifeGameConflictResolver";

const key = accountStorageKey("owner", "neuro-recovery-v1");
const local = { startDate: null, defeatedBosses: ["b1"], bestStreakDays: 9, claimedCoins: [1] };
const here = () => JSON.parse(localStorage.getItem(key)!);
beforeEach(() => { localStorage.clear(); localStorage.setItem(key, JSON.stringify(local)); saved.mockReset(); mutate.conflict = false; Object.defineProperty(globalThis.crypto, "subtle", { value: webcrypto.subtle, configurable: true }); });
afterEach(cleanup);
const openChoices = async (done = vi.fn()) => {
  render(<LifeGameConflictResolver userId="owner" onResolved={done} />);
  fireEvent.click(screen.getByRole("button", { name: "Escolher a versão do LifeGame" }));
  await screen.findByRole("button", { name: "Usar a da conta" });
  return done;
};
it("mostra as duas versões e usa a da conta mesmo com horários diferentes, guardando a outra", async () => {
  const done = await openChoices();
  expect(screen.getByText(/sem jornada em andamento, recorde de 9 dias/)).toBeInTheDocument();
  expect(screen.getByText(/início em 31\/12\/2026 às 13:40, recorde de 12 dias/)).toBeInTheDocument();
  expect(here()).toEqual(local);
  fireEvent.click(screen.getByRole("button", { name: "Usar a da conta" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(here()).toEqual(cloud.data);
  const backup = Object.keys(localStorage).find(item => item.startsWith("fin_lifegame_conflict_backup_owner_"))!;
  expect(JSON.parse(localStorage.getItem(backup)!)).toMatchObject({ local, cloud: cloud.data });
});
it("usa a deste dispositivo e envia para a conta", async () => {
  const done = await openChoices();
  fireEvent.click(screen.getByRole("button", { name: "Usar a deste dispositivo" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(saved.mock.calls[0][0]).toMatchObject({ data: local });
  expect(here()).toEqual(local);
});
it("não substitui a cópia local se a conta mudar durante a confirmação", async () => {
  const done = await openChoices();
  mutate.conflict = true;
  fireEvent.click(screen.getByRole("button", { name: "Usar a da conta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("versão da conta mudou");
  expect(here()).toEqual(local);
  expect(done).not.toHaveBeenCalled();
});
