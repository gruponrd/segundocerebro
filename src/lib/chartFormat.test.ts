import { expect, it } from "vitest";
import { axisMoney, niceAxisMax } from "./chartFormat";

it("abrevia valores de eixo sem casas decimais artificiais", () => {
  expect(axisMoney(0)).toBe("0");
  expect(axisMoney(850)).toBe("850");
  expect(axisMoney(1200).replace(/\s/g, " ")).toBe("1,2 mil");
});

it("arredonda o topo da escala para um valor redondo", () => {
  expect(niceAxisMax(1100)).toBe(2000);
  expect(niceAxisMax(1000)).toBe(1000);
  expect(niceAxisMax(2300)).toBe(2500);
  expect(niceAxisMax(0)).toBe(1);
});
