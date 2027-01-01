import type { Json } from "@/integrations/supabase/types";
import { journeyDate, journeyStartInstant } from "@/lib/lifeGameDates";

export interface LifeGameCopy {
  startDate: string | null;
  startTime?: string;
  defeatedBosses: string[];
  bestStreakDays: number;
  claimedCoins?: number[];
}
const KNOWN_FIELDS = new Set(["startDate", "startTime", "defeatedBosses", "bestStreakDays", "claimedCoins"]);

export function isLifeGameCopy(value: unknown): value is LifeGameCopy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const copy = value as Record<string, unknown>;
  return (copy.startDate === null || (typeof copy.startDate === "string" && journeyDate(copy.startDate) !== null))
    && (copy.startTime === undefined || typeof copy.startTime === "string")
    && Array.isArray(copy.defeatedBosses) && copy.defeatedBosses.every(item => typeof item === "string")
    && typeof copy.bestStreakDays === "number" && Number.isFinite(copy.bestStreakDays)
    && (copy.claimedCoins === undefined || (Array.isArray(copy.claimedCoins) && copy.claimedCoins.every(item => Number.isInteger(item) && item >= 0)));
}

const startDay = (copy: LifeGameCopy) => copy.startDate === null ? null : journeyDate(copy.startDate);
const startInstant = (copy: LifeGameCopy) => copy.startDate === null ? null : journeyStartInstant(copy.startDate, copy.startTime ?? "00:00");
/** Older copies have no time, so a missing one does not make it another journey. */
const sameJourney = (a: LifeGameCopy, b: LifeGameCopy) => startDay(a) === startDay(b)
  && (a.startTime === undefined || b.startTime === undefined || a.startTime === b.startTime);
const union = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])];

/**
 * Decide which journey is current when this device and the cloud both changed.
 * An open page keeps raising the record of whatever journey it holds, so a device left
 * behind looks edited and its record is inflated: a journey that lost never sets the record.
 * `base` is the last copy both sides shared. Returns null when only the user can tell.
 */
export function resolveLifeGameCopies(local: unknown, cloud: unknown, base: unknown): Json | null {
  if (!isLifeGameCopy(local) || !isLifeGameCopy(cloud)) return null;
  const left = local as unknown as Record<string, Json>, right = cloud as unknown as Record<string, Json>;
  for (const key of union(Object.keys(left), Object.keys(right))) {
    if (!KNOWN_FIELDS.has(key) && JSON.stringify(left[key]) !== JSON.stringify(right[key])) return null;
  }
  if (sameJourney(local, cloud)) {
    return {
      ...left, ...right,
      defeatedBosses: union(local.defeatedBosses, cloud.defeatedBosses),
      bestStreakDays: Math.max(local.bestStreakDays, cloud.bestStreakDays),
      claimedCoins: union(local.claimedCoins ?? [], cloud.claimedCoins ?? []).sort((a, b) => a - b),
    };
  }
  if (isLifeGameCopy(base)) {
    if (sameJourney(local, base)) return right;
    if (sameJourney(cloud, base)) return left;
  }
  const localStart = startInstant(local), cloudStart = startInstant(cloud);
  if (localStart === null || cloudStart === null || localStart === cloudStart) return null;
  return cloudStart > localStart ? right : { ...left, bestStreakDays: Math.max(local.bestStreakDays, cloud.bestStreakDays) };
}
