import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

const stages = [
  { id: "before", number: "01", label: "BEFORE", title: "Prepare with a trusted signal", body: "ESP32 field sensors report through a LoRa mesh secured with AES-256-CTR and HMAC. Deterministic rules turn verified readings into clear, zero-hallucination alerts.", link: "/map", linkLabel: "Review zone readiness", tag: "SENSE · VERIFY · PREPARE" },
  { id: "during", number: "02", label: "DURING", title: "Coordinate response in real time", body: "MONJED routes clear instructions while volunteer teams and rescue robot digital twins receive coordinated dispatch details for active incidents.", link: "/help", linkLabel: "Open assistance hub", tag: "ALERT · DISPATCH · SUPPORT" },
  { id: "after", number: "03", label: "AFTER", title: "Learn from what happened", body: "Ground reports are audited against field observations and response records, building an accountable view of impact and recovery over time.", link: "/trends", linkLabel: "Explore incident trends", tag: "AUDIT · RECOVER · IMPROVE" },
];

export default function DisasterLifecycleStepper() {
  const [active, setActive] = useState(0);
  const select = (index) => setActive((index + stages.length) % stages.length);
  const current = stages[active];

  return (
    <section className="space-y-7" aria-label="Disaster lifecycle">
      <div className="relative">
        <div className="absolute left-[12%] right-[12%] top-1/2 h-px -translate-y-1/2 bg-line" />
        <motion.div className="absolute left-[12%] top-1/2 h-px -translate-y-1/2 bg-amber" animate={{ width: `${active * 38}%` }} transition={{ type: "spring", stiffness: 120, damping: 22 }} />
        <div role="tablist" aria-label="Disaster response phase" className="relative grid grid-cols-3 gap-2">
          {stages.map((stage, index) => (
            <button key={stage.id} type="button" role="tab" aria-selected={active === index} aria-controls="lifecycle-stage-panel" id={`lifecycle-tab-${stage.id}`} tabIndex={active === index ? 0 : -1} onClick={() => select(index)} onKeyDown={(event) => { if (event.key === "ArrowRight") { event.preventDefault(); select(active + 1); document.getElementById(`lifecycle-tab-${stages[(active + 1) % stages.length].id}`)?.focus(); } if (event.key === "ArrowLeft") { event.preventDefault(); select(active - 1); document.getElementById(`lifecycle-tab-${stages[(active + stages.length - 1) % stages.length].id}`)?.focus(); } }} className="group relative flex flex-col items-center gap-2">
              <span className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-night font-mono text-[11px] text-mist group-hover:border-amber/60">
                {active === index && <motion.span layoutId="lifecycle-pill" className="absolute inset-0 rounded-full border border-amber bg-amber/15" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">{stage.number}</span>
              </span>
              <span className={`font-mono text-[10px] tracking-[0.14em] ${active === index ? "text-amber" : "text-muted"}`}>{stage.number} · {stage.label}</span>
            </button>
          ))}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.article key={current.id} id="lifecycle-stage-panel" role="tabpanel" aria-labelledby={`lifecycle-tab-${current.id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }} className="rounded-2xl border border-line bg-panel p-5 sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-4"><span className="font-mono text-[10px] tracking-[0.16em] text-amber">{current.tag}</span><span className="font-mono text-xs text-muted">PHASE {current.number} / 03</span></div>
          <h3 className="text-xl font-semibold text-bone sm:text-2xl">{current.title}</h3>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-mist">{current.body}</p>
          <Link to={current.link} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-amber hover:text-amber-bright focus-visible:outline focus-visible:outline-amber">{current.linkLabel}<span aria-hidden="true">→</span></Link>
        </motion.article>
      </AnimatePresence>
    </section>
  );
}
