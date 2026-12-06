const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** Rótulo curto de valores em reais nos eixos dos gráficos: 850, 1,2 mil, 3 mi. */
export const axisMoney = (value: number) => compact.format(value);

/** Topo de escala arredondado (1, 2, 2,5 ou 5 vezes uma potência de 10), para os rótulos do eixo saírem redondos. */
export function niceAxisMax(value: number): number {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(item => item * power >= value) ?? 10;
  return step * power;
}
