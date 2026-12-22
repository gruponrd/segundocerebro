const INK_DARK = "#0b0d0a";
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Luminância relativa (WCAG) de uma cor #RRGGBB. */
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Texto sobre a cor: escuro ou branco, o que tiver mais contraste. */
export const inkOn = (hex: string) => (luminance(hex) + 0.05) / (luminance(INK_DARK) + 0.05) >= 1.05 / (luminance(hex) + 0.05) ? INK_DARK : "#ffffff";
/** Destaque sobre o fundo escuro: cores muito escuras são clareadas mantendo o tom, para a linha e os filtros aparecerem. */
export function lift(hex: string) {
  let [r, g, b] = rgb(hex);
  for (let i = 0; i < 8 && luminance(`#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`) < 0.18; i++) {
    r += (255 - r) * 0.18; g += (255 - g) * 0.18; b += (255 - b) * 0.18;
  }
  return `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}
