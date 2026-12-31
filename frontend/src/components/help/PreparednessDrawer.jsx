import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Printer, RotateCcw, X } from "lucide-react";
import { useLanguage } from "../../lib/i18n.jsx";
import {
  getHelpCopy,
  HELP_HAZARD_IDS,
  PREPAREDNESS_CHECKLISTS,
} from "../../data/helpCopy.js";

const STORAGE_KEY = "monjed_prep_checklist_v1";
const EASE_OUT = [0.22, 1, 0.36, 1];

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function getChecklistProgress(hazard = "flood") {
  const safeHazard = PREPAREDNESS_CHECKLISTS[hazard] ? hazard : "flood";
  const groups = PREPAREDNESS_CHECKLISTS[safeHazard];
  const saved = readSaved()[safeHazard] || {};
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const ready = groups.reduce(
    (sum, group, groupIndex) =>
      sum +
      group.items.filter((_, itemIndex) =>
        Boolean(saved[`${groupIndex}-${itemIndex}`])
      ).length,
    0
  );
  return { ready, total };
}

export default function PreparednessDrawer({
  open,
  onClose,
  hazard = "flood",
  onHazardChange,
}) {
  const { lang, dir } = useLanguage();
  const copy = getHelpCopy(lang);
  const reducedMotion = useReducedMotion();
  const [selection, setSelection] = useState({ source: hazard, value: hazard });
  const [checked, setChecked] = useState(() => readSaved());
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  const requestedHazard = selection.source === hazard ? selection.value : hazard;
  const safeHazard = PREPAREDNESS_CHECKLISTS[requestedHazard]
    ? requestedHazard
    : "flood";
  const groups = PREPAREDNESS_CHECKLISTS[safeHazard];
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const ready = groups.reduce(
    (sum, group, groupIndex) =>
      sum +
      group.items.filter((_, itemIndex) =>
        Boolean(checked[safeHazard]?.[`${groupIndex}-${itemIndex}`])
      ).length,
    0
  );
  const progress = total ? ready / total : 0;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      /* Keep the checklist usable when storage is unavailable. */
    }
  }, [checked]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    closeButtonRef.current?.focus();
    return () => {
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
      if (event.key === "Tab") {
        const dialog = document.querySelector(
          '[role="dialog"][aria-labelledby="prep-drawer-title"]'
        );
        const focusable = dialog?.querySelectorAll(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const changeHazard = (value) => {
    setSelection({ source: hazard, value });
    onHazardChange?.(value);
  };

  const toggleItem = (key) =>
    setChecked((current) => ({
      ...current,
      [safeHazard]: {
        ...(current[safeHazard] || {}),
        [key]: !current[safeHazard]?.[key],
      },
    }));

  const reset = () =>
    setChecked((current) => ({ ...current, [safeHazard]: {} }));

  const slideOffset = dir === "rtl" ? "-100%" : "100%";

  const drawerContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          dir={dir}
          className="fixed inset-0 z-[100] flex justify-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
        >
          <button
            type="button"
            aria-label={copy.drawer.close}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-night/75 backdrop-blur-sm"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="prep-drawer-title"
            initial={reducedMotion ? false : { x: slideOffset }}
            animate={{ x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { x: slideOffset }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="print-keep relative z-10 flex h-full w-full max-w-xl flex-col border-s border-line bg-panel shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-6">
              <div>
                <p className="text-[13px] font-semibold text-amber">
                  {copy.drawer.eyebrow}
                </p>
                <h2
                  id="prep-drawer-title"
                  className="mt-1 font-display text-xl font-bold text-bone"
                >
                  {copy.drawer.title}
                </h2>
              </div>
              <motion.button
                ref={closeButtonRef}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                onClick={onClose}
                aria-label={copy.drawer.close}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-mist hover:border-mist/40 hover:text-bone transition-colors duration-150 ease-monjed focus-visible:outline focus-visible:outline-amber"
              >
                <X size={15} aria-hidden="true" />
                {copy.drawer.close}
              </motion.button>
            </header>

            <div className="flex items-center gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="relative h-12 w-12 shrink-0">
                <svg
                  viewBox="0 0 48 48"
                  className="h-12 w-12 -rotate-90"
                  aria-label={copy.drawer.readyOf(ready, total)}
                  role="img"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    className="text-line"
                  />
                  <motion.circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="119.4"
                    animate={{ strokeDashoffset: 119.4 * (1 - progress) }}
                    transition={{ duration: reducedMotion ? 0 : 0.35, ease: EASE_OUT }}
                    className={progress === 1 ? "text-teal" : "text-amber"}
                  />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-[11px] font-bold text-bone tabular-nums">
                  {Math.round(progress * 100)}%
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-bone tabular-nums">
                  {copy.drawer.readyOf(ready, total)}
                </p>
                <p className="mt-0.5 text-xs text-slate">
                  {copy.drawer.savedNote}
                </p>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
              <div>
                <p className="mb-2 text-[13px] font-semibold text-mist">
                  {copy.drawer.hazardLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {HELP_HAZARD_IDS.map((hid) => {
                    const active = safeHazard === hid;
                    return (
                      <motion.button
                        key={hid}
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                        onClick={() => changeHazard(hid)}
                        className={`relative rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ease-monjed ${
                          active
                            ? "border-amber/60 text-bone"
                            : "border-line bg-raised text-mist hover:text-bone"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="prep-hazard-pill"
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-lg bg-amber/15"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">
                          {copy.hazards[hid]?.label || hid}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={safeHazard}
                  initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: EASE_OUT }}
                  className="space-y-4"
                >
                  {groups.map((group, groupIndex) => (
                    <section
                      key={group.title}
                      className="rounded-xl border border-line bg-raised p-4"
                    >
                      <h3 className="mb-3 text-sm font-semibold text-bone">
                        {group.title}
                      </h3>
                      <ul className="space-y-2.5">
                        {group.items.map((item, itemIndex) => {
                          const key = `${groupIndex}-${itemIndex}`;
                          const isChecked = Boolean(checked[safeHazard]?.[key]);
                          return (
                            <li key={key}>
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isChecked}
                                onClick={() => toggleItem(key)}
                                className={`flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-start text-sm leading-5 transition-colors duration-150 ease-monjed ${
                                  isChecked
                                    ? "bg-teal/8 text-slate line-through"
                                    : "text-mist hover:bg-panel/60 hover:text-bone"
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ease-monjed ${
                                    isChecked
                                      ? "border-teal bg-teal text-ink"
                                      : "border-line bg-panel"
                                  }`}
                                >
                                  <AnimatePresence initial={false}>
                                    {isChecked && (
                                      <motion.span
                                        initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        exit={{ scale: 0.4, opacity: 0 }}
                                        transition={{ duration: 0.14 }}
                                      >
                                        <Check size={13} strokeWidth={3} aria-hidden="true" />
                                      </motion.span>
                                    )}
                                  </AnimatePresence>
                                </span>
                                <span className="flex-1">{item}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>

            <footer className="flex justify-between gap-3 border-t border-line p-5 sm:p-6">
              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2 text-sm text-mist hover:border-mist/40 hover:text-bone transition-colors duration-150 ease-monjed"
              >
                <RotateCcw size={14} aria-hidden="true" />
                {copy.drawer.reset}
              </motion.button>
              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink hover:bg-amber-bright transition-colors duration-150 ease-monjed"
              >
                <Printer size={14} aria-hidden="true" />
                {copy.drawer.print}
              </motion.button>
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== "undefined"
    ? createPortal(drawerContent, document.body)
    : drawerContent;
}
