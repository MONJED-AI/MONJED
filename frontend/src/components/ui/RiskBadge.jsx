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
    high: "bg-[#b91c3c]/12 text-[#b91c3c] dark:text-rose-300 border-[#b91c3c]/35 dark:border-rose-400/40",
    critical:
      "bg-[#b91c3c]/18 text-[#9f1239] dark:text-rose-200 border-[#b91c3c]/45 dark:border-rose-400/55",
    medium:
      "bg-[#a14908]/12 text-[#a14908] dark:text-amber-300 border-[#a14908]/35 dark:border-amber-400/45",
    low: "bg-[#0f766e]/12 text-[#0f766e] dark:text-teal-300 border-[#0f766e]/35 dark:border-teal-400/40",
  };

  const labels = {
    high: "High",
    critical: "Critical",
    medium: "Medium",
    low: "Low",
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
        styles[key] || styles.low
      }`}
    >
      {labels[key] || labels.low}
    </span>
  );
}
