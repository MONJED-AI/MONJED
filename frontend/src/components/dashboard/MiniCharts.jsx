/** Lightweight subtractive SVG charts for dashboard overview panels. */

export function DonutChart({
  segments,
  size = 136,
  thickness = 16,
  centerLabel,
  centerValue,
}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1;
  const items = segments.reduce((acc, seg) => {
    const len = (seg.value / total) * c;
    const prevEnd = acc.length ? acc[acc.length - 1].end : 0;
    acc.push({ seg, len, offset: prevEnd, end: prevEnd + len });
    return acc;
  }, []);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={thickness}
          className="text-line"
        />
        {items.map(({ seg, len, offset }) => (
          <circle
            key={seg.label}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth={thickness}
            strokeDasharray={`${len} ${c - len}`}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        {centerValue != null && (
          <span className="font-display text-2xl font-bold tabular-nums leading-none text-bone">
            {centerValue}
          </span>
        )}
        {centerLabel && (
          <span className="mt-1 text-xs font-medium text-slate">
            {centerLabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function BarChart({ rows, max = null, height = 160 }) {
  const peak = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="w-full" style={{ height }}>
      <div className="flex h-full items-end gap-2.5 border-b border-line pb-1">
        {rows.map((row) => {
          const pct = Math.max(4, (row.value / peak) * 100);
          return (
            <div
              key={row.label}
              className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
            >
              <span className="text-xs font-medium text-mist tabular-nums">
                {row.value}
              </span>
              <div
                className="w-full rounded-t transition-[height] duration-300 ease-monjed"
                style={{
                  height: `${pct}%`,
                  background: row.color || "var(--color-amber)",
                }}
                title={`${row.label}: ${row.value}`}
              />
              <span className="text-xs text-slate truncate w-full text-center">
                {row.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SparkBars({ values, color = "var(--color-teal)" }) {
  const peak = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-0.5 h-10" aria-hidden="true">
      {values.map((v, i) => (
        <div
          key={i}
          className="flex-1 rounded-xs min-w-[3px]"
          style={{
            height: `${Math.max(8, (v / peak) * 100)}%`,
            background: color,
            opacity: 0.4 + (v / peak) * 0.6,
          }}
        />
      ))}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2.5 text-sm text-mist">
          <span
            className="h-2.5 w-2.5 rounded-xs shrink-0"
            style={{ background: item.color }}
          />
          <span className="flex-1 truncate">{item.label}</span>
          <span className="font-medium tabular-nums text-bone">
            {item.value}
          </span>
        </li>
      ))}
    </ul>
  );
}
