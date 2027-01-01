import { expect, it } from "vitest";
import { resolveLifeGameCopies } from "./lifeGameReconcile";

const journey = (startDate: string | null, startTime?: string, rest = {}) => ({ startDate, ...(startTime ? { startTime } : {}), defeatedBosses: [] as string[], bestStreakDays: 12, claimedCoins: [] as number[], ...rest });

it("na mesma jornada junta as conquistas e fica com o maior recorde", () => {
  const local = journey("2026-12-18", undefined, { defeatedBosses: ["b1", "b2"], bestStreakDays: 9, claimedCoins: [7, 1] });
  const cloud = journey("2026-12-18", "20:25", { defeatedBosses: ["b1", "b3"], bestStreakDays: 7, claimedCoins: [1, 3] });
  expect(resolveLifeGameCopies(local, cloud, null)).toEqual({ startDate: "2026-12-18", startTime: "20:25", defeatedBosses: ["b1", "b2", "b3"], bestStreakDays: 9, claimedCoins: [1, 3, 7] });
  expect(resolveLifeGameCopies(cloud, local, null)).toMatchObject({ startTime: "20:25", bestStreakDays: 9 });
  expect(local.claimedCoins).toEqual([7, 1]);
});
it("sem base em comum vale a jornada que começou por último, e a antiga não define o recorde", () => {
  const old = journey("2026-09-19T03:00:00.000Z", undefined, { bestStreakDays: 104, claimedCoins: [1, 3] });
  const now = journey("2026-12-31", "13:40");
  expect(resolveLifeGameCopies(old, now, null)).toEqual(now);
  expect(resolveLifeGameCopies(journey("2026-12-31", "13:40", { bestStreakDays: 3 }), journey("2026-12-18", "20:25"), null)).toMatchObject({ startDate: "2026-12-31", bestStreakDays: 12 });
  expect(resolveLifeGameCopies(journey("2026-12-31", "08:00"), now, null)).toEqual(now);
});
it("com base em comum vale o lado que mudou a jornada, mesmo para parar ou corrigir o horário", () => {
  const base = journey("2026-12-18", "20:25"), counted = { ...base, bestStreakDays: 14 };
  const stopped = journey(null), earlier = journey("2026-12-18", "08:00");
  expect(resolveLifeGameCopies(counted, stopped, base)).toEqual(stopped);
  expect(resolveLifeGameCopies(stopped, counted, base)).toEqual(stopped);
  expect(resolveLifeGameCopies(counted, earlier, base)).toEqual(earlier);
});
it("deixa a escolha para a pessoa quando não dá para saber ou os dados são estranhos", () => {
  const now = journey("2026-12-31", "13:40");
  expect(resolveLifeGameCopies(journey(null), now, null)).toBeNull();
  expect(resolveLifeGameCopies({ ...now, extra: "a" }, { ...now, extra: "b" }, null)).toBeNull();
  expect(resolveLifeGameCopies(now, { ...now, claimedCoins: "wrong" }, null)).toBeNull();
  expect(resolveLifeGameCopies(now, journey("2026-02-30"), null)).toBeNull();
  expect(resolveLifeGameCopies(null, now, null)).toBeNull();
});
