import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useLanguage } from "../../lib/i18n.jsx";

export default function DisasterLifecycleStepper() {
  const { t } = useLanguage();
  const phases = t.preparedness.phases;
  const [active, setActive] = useState(0);
  const select = (index) => setActive((index + phases.length) % phases.length);
  const current = phases[active] || phases[0];

  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Disaster preparedness phases"
        className="flex flex-wrap border-b border-line gap-2"
      >
        {phases.map((phase, index) => {
          const isSelected = active === index;
          return (
            <button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="preparedness-stage-panel"
              id={`preparedness-tab-${phase.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  const next = (active + 1) % phases.length;
                  select(next);
                  document.getElementById(`preparedness-tab-${phases[next].id}`)?.focus();
                }
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  const prev = (active - 1 + phases.length) % phases.length;
                  select(prev);
                  document.getElementById(`preparedness-tab-${phases[prev].id}`)?.focus();
                }
              }}
              className={`relative px-4 py-3 text-sm font-semibold transition-colors duration-150 ease-monjed ${
                isSelected
                  ? "text-amber border-b-2 border-amber -mb-px"
                  : "text-slate hover:text-bone"
              }`}
            >
              {phase.label}
            </button>
          );
        })}
      </div>

      <article
        id="preparedness-stage-panel"
        role="tabpanel"
        aria-labelledby={`preparedness-tab-${current.id}`}
        className="grid lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-12 items-start pt-1"
      >
        <div>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-bone">
            {current.heading}
          </h3>
          <p className="mt-3 text-base leading-relaxed text-mist">
            {current.body}
          </p>
          <Link
            to={current.link}
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-amber hover:text-amber-bright transition-colors duration-150 ease-monjed"
          >
            {current.linkLabel} <ArrowRight size={15} className="rtl:rotate-180" />
          </Link>
        </div>

        <ol className="space-y-4 border-t lg:border-t-0 lg:border-s border-line pt-6 lg:pt-0 lg:ps-10">
          {current.steps.map((step, idx) => (
            <li key={step} className="flex gap-3.5 text-sm text-mist leading-relaxed">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-[13px] font-semibold text-amber tabular-nums">
                {idx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
