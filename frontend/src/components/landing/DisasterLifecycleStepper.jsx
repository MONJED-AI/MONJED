import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const PHASES = [
  {
    id: "before",
    label: "Before an event",
    heading: "Prepare with clear, early notice",
    body: "Local monitoring stations and regional observations issue advisories before rivers rise, severe storms make landfall, or heatwaves peak, giving households, schools, and local offices time to get ready.",
    steps: [
      "Check live hazard levels for your city or river basin on the regional map.",
      "Review household emergency contacts, water reserves, and nearest higher ground.",
      "Register your preferred language so urgent bulletins reach you right away.",
    ],
    link: "/map",
    linkLabel: "Check live regional conditions",
  },
  {
    id: "during",
    label: "During an alert",
    heading: "Stay safe and coordinate help on the ground",
    body: "Plain-language safety guidance reaches residents across phones and web while emergency help requests and local road reports help community volunteers reach people who cannot evacuate alone.",
    steps: [
      "Follow official shelter or evacuation guidance for the specific hazard.",
      "Report flooded roads, downed power lines, or blocked bridges in your area.",
      "Send an emergency help request with medical or mobility needs, with no account required.",
    ],
    link: "/help",
    linkLabel: "Open emergency assistance",
  },
  {
    id: "after",
    label: "After and recovery",
    heading: "Support recovery and strengthen readiness",
    body: "Verified local reports and incident logs help communities track damage, confirm when routes reopen safely, and plan stronger preparedness ahead of the next season.",
    steps: [
      "Wait for official all-clear updates before returning to flooded or damaged buildings.",
      "Check regional trend history to see recurring flood or tremor patterns.",
      "Join local volunteer networks to strengthen neighborhood response capacity.",
    ],
    link: "/trends",
    linkLabel: "View regional hazard history",
  },
];

export default function DisasterLifecycleStepper() {
  const [active, setActive] = useState(0);
  const select = (index) => setActive((index + PHASES.length) % PHASES.length);
  const current = PHASES[active];

  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Disaster preparedness phases"
        className="flex flex-wrap border-b border-line gap-2"
      >
        {PHASES.map((phase, index) => {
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
                  const next = (active + 1) % PHASES.length;
                  select(next);
                  document.getElementById(`preparedness-tab-${PHASES[next].id}`)?.focus();
                }
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  const prev = (active - 1 + PHASES.length) % PHASES.length;
                  select(prev);
                  document.getElementById(`preparedness-tab-${PHASES[prev].id}`)?.focus();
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
            {current.linkLabel} <ArrowRight size={15} />
          </Link>
        </div>

        <ol className="space-y-4 border-t lg:border-t-0 lg:border-l border-line pt-6 lg:pt-0 lg:pl-10">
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
