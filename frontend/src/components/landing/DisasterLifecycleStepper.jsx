import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, HeartHandshake, ShieldAlert, Siren } from "lucide-react";
import { useLanguage } from "../../lib/i18n.jsx";

const PHASE_META = {
  before: {
    icon: ShieldAlert,
    accentText: "text-amber",
    accentBg: "bg-amber",
    accentSoft: "bg-amber/12 text-amber",
    dot: "bg-amber",
  },
  during: {
    icon: Siren,
    accentText: "text-crimson",
    accentBg: "bg-crimson",
    accentSoft: "bg-crimson/12 text-crimson",
    dot: "bg-crimson",
  },
  after: {
    icon: HeartHandshake,
    accentText: "text-teal",
    accentBg: "bg-teal",
    accentSoft: "bg-teal/12 text-teal",
    dot: "bg-teal",
  },
};

export default function DisasterLifecycleStepper() {
  const { t } = useLanguage();
  const reduced = Boolean(useReducedMotion());
  const phases = t.preparedness.phases;
  const [active, setActive] = useState(0);
  const select = (index) => setActive((index + phases.length) % phases.length);
  const current = phases[active] || phases[0];
  const meta = PHASE_META[current.id] || PHASE_META.before;
  const PhaseIcon = meta.icon;

  return (
    <div className="space-y-8">
      {t.preparedness.subheading && (
        <p className="max-w-2xl text-base text-mist leading-relaxed -mt-4">
          {t.preparedness.subheading}
        </p>
      )}

      <div
        role="tablist"
        aria-label="Disaster preparedness phases"
        className="flex flex-wrap border-b border-line gap-2"
      >
        {phases.map((phase, index) => {
          const isSelected = active === index;
          const tabMeta = PHASE_META[phase.id] || PHASE_META.before;
          const TabIcon = tabMeta.icon;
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
              className={`relative inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors duration-150 ease-monjed ${
                isSelected
                  ? tabMeta.accentText
                  : "text-slate hover:text-bone"
              }`}
            >
              <TabIcon size={15} className="shrink-0" />
              <span>{phase.label}</span>
              {isSelected && (
                <motion.span
                  layoutId="preparedness-tab-indicator"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 420, damping: 32 }
                  }
                  className={`absolute inset-x-0 -bottom-px h-[2.5px] rounded-full ${tabMeta.accentBg}`}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.article
          key={current.id}
          id="preparedness-stage-panel"
          role="tabpanel"
          aria-labelledby={`preparedness-tab-${current.id}`}
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="grid lg:grid-cols-[1.02fr_1fr] gap-8 lg:gap-12 items-start pt-1"
        >
          <div>
            <div className="flex items-center gap-3">
              <span
                className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.accentSoft}`}
              >
                {!reduced && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 rounded-xl ${meta.dot} opacity-15 animate-ping`}
                  />
                )}
                <PhaseIcon size={19} className="relative" />
              </span>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-bone">
                {current.heading}
              </h3>
            </div>

            <p className="mt-4 text-base leading-relaxed text-mist">
              {current.body}
            </p>

            {current.detail && (
              <p className="mt-3 text-sm leading-relaxed text-slate">
                {current.detail}
              </p>
            )}

            {Array.isArray(current.highlights) && current.highlights.length > 0 && (
              <dl className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-line py-4">
                {current.highlights.map((item, idx) => (
                  <motion.div
                    key={item.label}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: reduced ? 0 : 0.08 + idx * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <dt className="text-xs font-medium text-slate">
                      {item.label}
                    </dt>
                    <dd className="mt-1 text-[13px] font-semibold text-bone">
                      {item.value}
                    </dd>
                  </motion.div>
                ))}
              </dl>
            )}

            <Link
              to={current.link}
              className={`group mt-6 inline-flex items-center gap-1.5 text-sm font-semibold ${meta.accentText} hover:underline`}
            >
              <span>{current.linkLabel}</span>
              <ArrowRight
                size={15}
                className="rtl:rotate-180 transition-transform duration-200 ease-monjed group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
              />
            </Link>
          </div>

          <ol className="relative space-y-4 border-t lg:border-t-0 lg:border-s border-line pt-6 lg:pt-0 lg:ps-10">
            {current.steps.map((step, idx) => (
              <motion.li
                key={step}
                initial={reduced ? false : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.3,
                  delay: reduced ? 0 : 0.04 + idx * 0.055,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group flex gap-3.5 rounded-lg p-2.5 -mx-2.5 text-sm text-mist leading-relaxed transition-colors duration-150 ease-monjed hover:bg-raised/45"
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-transform duration-200 ease-monjed group-hover:scale-105 ${meta.accentSoft}`}
                >
                  {idx + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </motion.li>
            ))}
          </ol>
        </motion.article>
      </AnimatePresence>
    </div>
  );
}
