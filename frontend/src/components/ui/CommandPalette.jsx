import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  Map,
  LifeBuoy,
  TrendingUp,
  Shield,
  FileWarning,
  Users,
  SunMoon,
  FileText,
  Home,
  X,
} from "lucide-react";
import { useTheme } from "../../lib/theme.jsx";
import { EASE_COMMAND } from "../../lib/motion.js";

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { toggle } = useTheme();

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("monjed:open-command", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("monjed:open-command", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const actions = useMemo(
    () => [
      { id: "home", label: "Command Home", hint: "3D Globe & Alert Simulator", icon: Home, run: () => navigate("/") },
      { id: "map", label: "Live Multi-Hazard Risk Map", hint: "Flood & Earthquake zones", icon: Map, run: () => navigate("/map") },
      { id: "help", label: "Request Emergency Help", hint: "Distress + Preparedness Checklist", icon: LifeBuoy, run: () => navigate("/help") },
      { id: "trends", label: "Hazard Trends & Zone Comparator", hint: "Unblended time-series", icon: TrendingUp, run: () => navigate("/trends") },
      { id: "report", label: "Submit Ground Report", hint: "Community hazard verification", icon: FileWarning, run: () => navigate("/report") },
      { id: "volunteer", label: "Volunteer & Staff Portal", hint: "Email OTP sign-in", icon: Users, run: () => navigate("/volunteer") },
      { id: "admin", label: "Operations & LoRa Security Console", hint: "Admin dashboard & Cyber Defense Lab", icon: Shield, run: () => navigate("/admin") },
      {
        id: "deck",
        label: "Open Executive Presentation (PowerPoint)",
        hint: "13-slide live MONJED deck",
        icon: FileText,
        run: () =>
          window.open(
            "https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2FMONJED-AI%2FMONJED%2Fmain%2Fdocs%2FMONJED_Presentation.pptx",
            "_blank",
            "noopener,noreferrer"
          ),
      },
      { id: "theme", label: "Toggle Dark / Light Mode", hint: "Switch command surface theme", icon: SunMoon, run: () => toggle() },
    ],
    [navigate, toggle]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  const overlay = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[12vh]"
        >
          <button
            type="button"
            aria-label="Close command palette"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-night/75 backdrop-blur-sm cursor-default"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="MONJED Command Palette"
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: EASE_COMMAND }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl shadow-black/40"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <Search size={16} className="text-amber shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to map, alert simulator, LoRa security, help…"
                className="w-full bg-transparent text-sm text-bone placeholder:text-slate focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 text-slate hover:text-bone"
              >
                <X size={15} />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate">
                  No matching MONJED commands.
                </p>
              ) : (
                filtered.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setQuery("");
                        item.run();
                      }}
                      className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-raised transition-colors group"
                    >
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-night/50 text-amber group-hover:border-amber/50">
                        <Icon size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-bone truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate truncate">
                          {item.hint}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-line bg-night/40 px-4 py-2 font-mono text-[10px] text-muted">
              <span>MONJED QUICK COMMAND</span>
              <span>ESC TO CLOSE</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== "undefined" ? createPortal(overlay, document.body) : overlay;
}
