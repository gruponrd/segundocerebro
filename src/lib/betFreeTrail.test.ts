import { describe, expect, it } from "vitest";
import { stopDate, TRAIL_STOPS, trailDateLabel, trailProgress } from "./betFreeTrail";

describe("trilha sem apostas", () => {
  it("marca os marcos atingidos, o próximo e a posição no trecho atual", () => {
    const result = trailProgress(10, "2026-12-01");
    expect(result.reached).toBe(3);
    expect(result.next).toMatchObject({ day: 14, daysLeft: 4, date: "2026-12-15", status: "next" });
    expect(result.stops.map(stop => stop.status).slice(0, 5)).toEqual(["reached", "reached", "reached", "next", "ahead"]);
    /* Entre o dia 7 e o dia 14: 3 de 7 dias. */
    expect(result.segmentIndex).toBe(3);
    expect(result.segmentProgress).toBeCloseTo(3 / 7);
  });

  it("no dia zero está no início da trilha e no fim depois de um ano", () => {
    const start = trailProgress(0, "2026-12-09");
    expect(start).toMatchObject({ reached: 0, segmentIndex: 0, segmentProgress: 0, next: { day: 1, daysLeft: 1 } });
    const end = trailProgress(400, "2025-01-01");
    expect(end).toMatchObject({ reached: TRAIL_STOPS.length, next: null, segmentIndex: TRAIL_STOPS.length, segmentProgress: 1 });
  });

  it("calcula as datas dos marcos em dias de calendário, inclusive com data antiga em ISO", () => {
    expect(stopDate("2026-02-27", 2)).toBe("2026-03-01");
    expect(stopDate("2026-12-01T03:00:00.000Z", 30)).toBe("2026-12-31");
    expect(stopDate("sem data", 1)).toBeNull();
    expect(trailDateLabel("2026-12-31")).toBe("31/12/2026");
  });
});
