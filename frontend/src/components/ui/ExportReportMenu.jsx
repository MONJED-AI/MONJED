import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, FileSpreadsheet, FileJson, Printer, ChevronDown } from "lucide-react";
import { EASE_COMMAND } from "../../lib/motion.js";

export default function ExportReportMenu({
  onExportCSV,
  onExportJSON,
  onPrint,
  label = "Export report",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block no-print">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-bone hover:border-amber/50 transition-colors disabled:opacity-50"
      >
        <Download size={13} className="text-amber" />
        <span>{label}</span>
        <ChevronDown
          size={12}
          className={`text-slate transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: EASE_COMMAND }}
            className="absolute right-0 mt-2 w-48 z-50 rounded-xl border border-line bg-panel shadow-xl shadow-black/20 p-1.5 space-y-0.5"
          >
            {onExportCSV && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onExportCSV();
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-mist hover:bg-raised hover:text-bone transition-colors"
              >
                <FileSpreadsheet size={14} className="text-teal shrink-0" />
                <span>Download CSV</span>
              </button>
            )}
            {onExportJSON && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onExportJSON();
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-mist hover:bg-raised hover:text-bone transition-colors"
              >
                <FileJson size={14} className="text-amber shrink-0" />
                <span>Download JSON</span>
              </button>
            )}
            {onPrint && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onPrint();
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-mist hover:bg-raised hover:text-bone transition-colors"
              >
                <Printer size={14} className="text-slate shrink-0" />
                <span>Print / Save PDF</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
