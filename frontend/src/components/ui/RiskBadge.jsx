export default function RiskBadge({ level = "low" }) {
  const normalized = String(level || "low").toLowerCase();
  const key =
    normalized === "moderate"
      ? "medium"
      : normalized === "critical"
        ? "critical"
        : normalized;

  // Adaptive light/dark semantic risk colors meeting WCAG 2.2 AA contrast
  const styles = {
    high: "bg-[#E11D48]/12 text-[#BE123C] dark:text-rose-300 border-[#E11D48]/35 dark:border-rose-400/40",
    critical:
      "bg-[#E11D48]/18 text-[#9F1239] dark:text-rose-200 border-[#E11D48]/45 dark:border-rose-400/55",
    medium:
      "bg-[#F59E0B]/15 text-[#B45309] dark:text-amber-300 border-[#F59E0B]/40 dark:border-amber-400/45",
    low: "bg-[#0D9488]/12 text-[#0F766E] dark:text-teal-300 border-[#0D9488]/35 dark:border-teal-400/40",
  };

  const labels = {
    high: "HIGH",
    critical: "CRITICAL",
    medium: "MEDIUM",
    low: "LOW",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] tracking-wider border uppercase ${
        styles[key] || styles.low
      }`}
    >
      {labels[key] || labels.low}
    </span>
  );
}
