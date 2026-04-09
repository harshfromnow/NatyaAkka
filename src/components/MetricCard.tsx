interface MetricCardProps {
  label: string;
  value: number | null | string;
  unit?: string;
  color?: "gold" | "teal" | "red" | "green";
  subtitle?: string;
}

const colorMap = {
  gold:  "#D4AF37",
  teal:  "#00CED1",
  red:   "#EF4444",
  green: "#22C55E",
};

export default function MetricCard({
  label,
  value,
  unit = "°",
  color = "gold",
  subtitle,
}: MetricCardProps) {
  const c = colorMap[color];
  const hasValue = value !== null && value !== undefined;
  const display = !hasValue
    ? "—"
    : typeof value === "number"
    ? value.toFixed(1)
    : value;

  return (
    <div className="metric-card rounded-xl p-3 sm:p-4 transition-all duration-200">
      <p className="text-[10px] sm:text-[11px] text-muted-foreground uppercase tracking-widest mb-1.5 font-medium">
        {label}
      </p>
      <div className="flex items-baseline gap-1">
        <span
          className="text-xl sm:text-2xl font-bold tabular-nums transition-all duration-300"
          style={{ color: c }}
        >
          {display}
        </span>
        {hasValue && (
          <span className="text-xs sm:text-sm text-muted-foreground">{unit}</span>
        )}
      </div>
      {subtitle && (
        <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">{subtitle}</p>
      )}
    </div>
  );
}
