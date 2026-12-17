/** Curva monotônica (Fritsch–Carlson): suave e sem passar abaixo de zero entre dois pontos. */
export function smoothPath(points: { x: number; y: number }[]) {
  if (points.length < 2) return "";
  const n = points.length;
  const dx = points.slice(1).map((p, i) => p.x - points[i].x);
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / dx[i]);
  const m = points.map((_, i) => i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${points[i].x + h},${points[i].y + m[i] * h} ${points[i + 1].x - h},${points[i + 1].y - m[i + 1] * h} ${points[i + 1].x},${points[i + 1].y}`;
  }
  return d;
}
