import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

const STORAGE_KEY = "monjed_prep_checklist_v1";
const categories = {
  flood: [
    { title: "Before Evacuation", items: ["Know routes to higher ground", "Keep important documents in a waterproof pouch", "Follow official evacuation instructions"] },
    { title: "Emergency Go-Bag", items: ["Water and ready-to-eat food", "Flashlight, radio, and spare batteries", "First aid kit and essential medication"] },
    { title: "Accessibility & Medical", items: ["Pack mobility aids and charging supplies", "Write down medical needs and emergency contacts", "Plan a trusted check-in partner"] },
  ],
  earthquake: [
    { title: "Before Evacuation", items: ["Secure heavy furniture and water heaters", "Identify safe cover away from windows", "Know outdoor assembly points"] },
    { title: "Emergency Go-Bag", items: ["Water and ready-to-eat food", "Flashlight, radio, and spare batteries", "Sturdy shoes, gloves, and first aid kit"] },
    { title: "Accessibility & Medical", items: ["Store glasses and medication in reach", "Plan support for stairs or blocked routes", "Share communication needs with contacts"] },
  ],
  fire: [
    { title: "Before Evacuation", items: ["Know two exits from each room", "Choose an outdoor family meeting point", "Keep exits and paths clear"] },
    { title: "Emergency Go-Bag", items: ["Water and ready-to-eat food", "Flashlight, radio, and spare batteries", "Copies of documents and first aid supplies"] },
    { title: "Accessibility & Medical", items: ["Keep medication and assistive devices ready", "Plan accessible exit assistance", "Share a contact and meeting plan"] },
  ],
  gas: [
    { title: "Before Evacuation", items: ["Know how to leave without using lifts", "Never operate switches near a suspected leak", "Call emergency services from a safe location"] },
    { title: "Emergency Go-Bag", items: ["Water and ready-to-eat food", "Phone, charger, and flashlight", "First aid kit and essential medication"] },
    { title: "Accessibility & Medical", items: ["Keep assistive equipment near an exit", "Identify who can help you leave quickly", "Keep emergency contacts easy to find"] },
  ],
};

function readSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
}

// eslint-disable-next-line react-refresh/only-export-components
export function getChecklistProgress(hazard = "flood") {
  const groups = categories[hazard] || categories.flood;
  const saved = readSaved()[hazard] || {};
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const ready = groups.reduce((sum, group, groupIndex) => sum + group.items.filter((_, itemIndex) => Boolean(saved[`${groupIndex}-${itemIndex}`])).length, 0);
  return { ready, total };
}

export default function PreparednessDrawer({ open, onClose, hazard = "flood", onHazardChange }) {
  const [selection, setSelection] = useState({ source: hazard, value: hazard });
  const [checked, setChecked] = useState(() => readSaved());
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const requestedHazard = selection.source === hazard ? selection.value : hazard;
  const safeHazard = categories[requestedHazard] ? requestedHazard : "flood";
  const groups = categories[safeHazard];
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const ready = groups.reduce((sum, group, groupIndex) => sum + group.items.filter((_, itemIndex) => Boolean(checked[safeHazard]?.[`${groupIndex}-${itemIndex}`])).length, 0);
  const progress = total ? ready / total : 0;

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(checked)); } catch { /* Keep the checklist usable when storage is unavailable. */ }
  }, [checked]);
  useLayoutEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    closeButtonRef.current?.focus();
    return () => { if (previousFocusRef.current instanceof HTMLElement) previousFocusRef.current.focus(); };
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
      if (event.key === "Tab") {
        const dialog = document.querySelector('[role="dialog"][aria-labelledby="prep-drawer-title"]');
        const focusable = dialog?.querySelectorAll('button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const changeHazard = (value) => { setSelection({ source: hazard, value }); onHazardChange?.(value); };
  const toggleItem = (key) => setChecked((current) => ({ ...current, [safeHazard]: { ...(current[safeHazard] || {}), [key]: !current[safeHazard]?.[key] } }));
  const reset = () => setChecked((current) => ({ ...current, [safeHazard]: {} }));

  const drawerContent = (
    <AnimatePresence>
      {open && <motion.div className="fixed inset-0 z-[100] flex justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Close preparedness checklist" onClick={onClose} className="absolute inset-0 cursor-default bg-night/70 backdrop-blur-sm" />
        <motion.aside role="dialog" aria-modal="true" aria-labelledby="prep-drawer-title" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 340, damping: 34 }} className="print-keep relative z-10 flex h-full w-full max-w-xl flex-col border-l border-line bg-panel shadow-2xl">
          <header className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-6"><div><p className="font-mono text-[10px] tracking-[0.16em] text-amber">READINESS CHECKLIST</p><h2 id="prep-drawer-title" className="mt-2 text-xl font-semibold text-bone">Prepare for the hazard</h2></div><button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close drawer" className="rounded-lg border border-line px-3 py-2 text-sm text-mist hover:text-bone focus-visible:outline focus-visible:outline-amber">Close</button></header>
          <div className="flex items-center gap-4 border-b border-line px-5 py-4 sm:px-6"><svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90" aria-label={`${ready} of ${total} checklist items ready`} role="img"><circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="4" className="text-line" /><motion.circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="119.4" animate={{ strokeDashoffset: 119.4 * (1 - progress) }} className="text-amber" /></svg><div><p className="text-sm font-semibold text-bone">{ready} / {total} ready</p><p className="mt-1 text-xs text-muted">Your progress is saved on this device.</p></div></div>
          <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6"><label className="block"><span className="mb-2 block font-mono text-[10px] tracking-widest text-muted">HAZARD</span><select value={safeHazard} onChange={(event) => changeHazard(event.target.value)} className="w-full rounded-lg border border-line bg-raised px-3 py-2.5 text-sm text-bone"><option value="flood">Flood</option><option value="earthquake">Earthquake</option><option value="fire">Fire</option><option value="gas">Gas</option></select></label>
            {groups.map((group, groupIndex) => <section key={group.title} className="rounded-xl border border-line bg-raised p-4"><h3 className="mb-3 text-sm font-semibold text-bone">{group.title}</h3><ul className="space-y-3">{group.items.map((item, itemIndex) => { const key = `${groupIndex}-${itemIndex}`; return <li key={key}><label className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-mist"><input type="checkbox" checked={Boolean(checked[safeHazard]?.[key])} onChange={() => toggleItem(key)} className="mt-0.5 h-4 w-4 accent-amber" /><span>{item}</span></label></li>; })}</ul></section>)}
          </div>
          <footer className="flex justify-between gap-3 border-t border-line p-5 sm:p-6"><button type="button" onClick={reset} className="rounded-lg border border-line px-4 py-2 text-sm text-mist hover:text-bone">Reset</button><button type="button" onClick={() => window.print()} className="rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-night hover:bg-amber-bright">Print checklist</button></footer>
        </motion.aside>
      </motion.div>}
    </AnimatePresence>
  );

  return typeof document !== "undefined" ? createPortal(drawerContent, document.body) : drawerContent;
}
