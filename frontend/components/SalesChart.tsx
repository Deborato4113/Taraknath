import type { SalesDay } from "../lib/types";

// Dependency-free SVG bar chart for the admin dashboard — one bar per day.
// Server-renderable (no hooks, no browser APIs); hovering a bar shows the
// day's revenue and order count through the native <title> tooltip.

const W = 720;
const H = 230;
const PAD = { top: 12, right: 8, bottom: 30, left: 48 };

// Rounds the top of the axis up to 1, 2, 5 or 10 × a power of ten.
function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const pow = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

function short(n: number): string {
  if (n >= 10000000) return `${+(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(n);
}

function dayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

export default function SalesChart({ data }: { data: SalesDay[] }) {
  if (!data?.length) return null;

  const max = niceMax(Math.max(...data.map((d) => d.revenue), 0));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / data.length;
  const barW = Math.max(slot * 0.68, 2);

  const total = data.reduce((a, d) => a + d.revenue, 0);
  const orders = data.reduce((a, d) => a + d.orders, 0);
  const ticks = [0, max / 2, max];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto"
      role="img"
      aria-label={`Daily revenue for the last ${data.length} days: ₹${total.toLocaleString("en-IN")} from ${orders} orders`}
    >
      {ticks.map((t) => {
        const y = PAD.top + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#e5e7eb" strokeWidth="1" />
            <text x={PAD.left - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#6b7280">
              ₹{short(t)}
            </text>
          </g>
        );
      })}

      {data.map((d, i) => {
        const h = (d.revenue / max) * innerH;
        const x = PAD.left + i * slot + (slot - barW) / 2;
        const y = PAD.top + innerH - h;
        return (
          <g key={d.date}>
            <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH} fill="transparent" />
            {d.revenue > 0 ? (
              <rect x={x} y={y} width={barW} height={h} fill="#1e40af" rx="1">
                <title>{`${dayLabel(d.date)} — ₹${d.revenue.toLocaleString("en-IN")} · ${d.orders} order${d.orders === 1 ? "" : "s"}`}</title>
              </rect>
            ) : (
              <rect x={x} y={PAD.top + innerH - 1.5} width={barW} height="1.5" fill="#d1d5db">
                <title>{`${dayLabel(d.date)} — no orders`}</title>
              </rect>
            )}
          </g>
        );
      })}

      {[0, Math.floor((data.length - 1) / 2), data.length - 1].map((i) => (
        <text
          key={i}
          x={PAD.left + i * slot + slot / 2}
          y={H - 10}
          textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
          fontSize="10"
          fill="#6b7280"
        >
          {dayLabel(data[i].date)}
        </text>
      ))}
    </svg>
  );
}
