import { fmtDay } from "@/lib/dates";

/** Small weight trend chart (server-rendered SVG). Points oldest → newest. */
export default function Sparkline({ points, height = 64 }: { points: { day: string; kg: number }[]; height?: number }) {
  if (points.length === 0) return null;
  const W = 220, H = height, padX = 8, top = 8, bottom = H - 22;
  const vals = points.map((p) => p.kg);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : padX + (i * (W - 2 * padX)) / (points.length - 1));
  const y = (v: number) => (max === min ? (top + bottom) / 2 : top + ((max - v) / span) * (bottom - top));
  const pts = points.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`);
  const firstP = points[0], lastP = points[points.length - 1];
  const area = `M${pts[0]} L${pts.slice(1).join(" L")} L${x(points.length - 1).toFixed(1)},${bottom + 4} L${x(0).toFixed(1)},${bottom + 4} Z`;
  const label = `Weight trend: ${points.map((p) => p.kg.toFixed(1)).join(", ")} lb from ${fmtDay(firstP.day)} to ${fmtDay(lastP.day)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: "100%", height: "auto", display: "block" }}>
      {points.length > 1 && <path d={area} fill="rgb(197 248 42 / .12)" />}
      {points.length > 1 && (
        <polyline points={pts.join(" ")} fill="none" stroke="#C5F82A" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.kg)} r={i === points.length - 1 ? 4 : 2.5}
          fill={i === points.length - 1 ? "#C5F82A" : "#0E1116"} stroke="#C5F82A" strokeWidth={1.5} />
      ))}
      <text x={padX} y={H - 6} fontSize={10} fill="#8B95A3">{fmtDay(firstP.day)} · {firstP.kg.toFixed(1)}</text>
      {points.length > 1 && (
        <text x={W - padX} y={H - 6} fontSize={10} fill="#8B95A3" textAnchor="end">{fmtDay(lastP.day)} · {lastP.kg.toFixed(1)}</text>
      )}
    </svg>
  );
}
