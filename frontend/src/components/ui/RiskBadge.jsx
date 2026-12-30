import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";

/**
 * Color Universal Design (JMA / CAP) risk badge:
 * encodes severity redundantly via luminance-contrast color + distinct icon shape + text.
 */
export default function RiskBadge({ level = "low" }) {
  const normalized = String(level || "low").toLowerCase();
  const key =
    normalized === "moderate"
      ? "medium"
      : normalized === "critical"
        ? "critical"
        : normalized;

  const config = {
    critical: {
      style:
        "bg-[#b91c3c]/18 text-[#9f1239] dark:text-rose-200 border-[#b91c3c]/45 dark:border-rose-400/55",
      label: "Critical",
      Icon: AlertOctagon,
    },
    high: {
      style:
        "bg-[#b91c3c]/12 text-[#b91c3c] dark:text-rose-300 border-[#b91c3c]/35 dark:border-rose-400/40",
      label: "High",
      Icon: AlertTriangle,
    },
    medium: {
      style:
        "bg-[#a14908]/12 text-[#a14908] dark:text-amber-300 border-[#a14908]/35 dark:border-amber-400/45",
      label: "Medium",
      Icon: Info,
    },
    low: {
      style:
        "bg-[#0f766e]/12 text-[#0f766e] dark:text-teal-300 border-[#0f766e]/35 dark:border-teal-400/40",
      label: "Low",
      Icon: CheckCircle2,
    },
  };

  const { style, label, Icon } = config[key] || config.low;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${style}`}
    >
      <Icon size={12} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
