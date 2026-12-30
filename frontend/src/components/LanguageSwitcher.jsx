import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useLanguage } from "../lib/i18n.jsx";

export default function LanguageSwitcher({ className = "" }) {
  const { lang, setLang, languages, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuId = useId();

  const current = languages.find((item) => item.code === lang) || languages[0];

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-label={t.nav.switchLanguage}
        title={`${t.nav.switchLanguage} (${current.label})`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-night/30 px-2.5 py-1.5 text-[13px] font-semibold text-bone hover:border-amber/50 hover:bg-raised/60 transition-colors duration-150 ease-monjed"
      >
        <Globe size={15} className="text-amber shrink-0" />
        <span className="tabular-nums">{current.short}</span>
        <ChevronDown
          size={13}
          className={`text-slate transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t.nav.switchLanguage}
          className="absolute end-0 mt-2 w-44 overflow-hidden rounded-xl border border-line bg-panel shadow-lg py-1.5 z-50"
        >
          {languages.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-start text-[13px] flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? "bg-amber/12 text-bone font-semibold"
                    : "text-mist hover:bg-raised hover:text-bone font-medium"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex w-6 text-xs font-bold text-amber">
                    {item.short}
                  </span>
                  <span dir={item.dir} lang={item.code} className="truncate">
                    {item.label}
                  </span>
                </span>
                {active && <Check size={14} className="text-amber shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
