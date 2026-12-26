import { motion, useReducedMotion } from "framer-motion";

const rings = [118, 188, 258, 328];

export default function OrbitalRadarBackdrop({ reduced = false }) {
  const prefersReducedMotion = useReducedMotion();
  const still = reduced || prefersReducedMotion;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_45%,rgba(59,130,246,0.13),transparent_52%)]" />
      <svg className="absolute right-[-18rem] top-1/2 h-[42rem] w-[42rem] -translate-y-1/2 text-amber/20 sm:right-[-12rem] lg:right-[-5rem]" viewBox="0 0 720 720" fill="none">
        <g className="text-amber/10" stroke="currentColor" strokeWidth="0.7">
          {Array.from({ length: 13 }, (_, index) => {
            const offset = 24 + index * 56;
            return <path key={`grid-${offset}`} d={`M${offset} 0V720M0 ${offset}H720`} />;
          })}
        </g>
        <g transform="translate(360 360)" stroke="currentColor">
          {rings.map((radius, index) => (
            <circle key={radius} r={radius} strokeWidth={index === 1 ? 1.2 : 0.8} strokeDasharray={index === 2 ? "2 8" : undefined} opacity={0.42 - index * 0.06} />
          ))}
          <circle r="78" fill="rgba(59,130,246,0.08)" strokeWidth="1" />
          <path d="M-340 0H340M0-340V340" strokeWidth="0.8" opacity="0.45" />
          {!still && <motion.path d="M0 0L0-328A328 328 0 0 1 232-232Z" fill="url(#radar-sweep)" stroke="none" animate={{ rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: "linear" }} style={{ transformOrigin: "center" }} />}
          <defs><linearGradient id="radar-sweep" x1="0" y1="0" x2="0" y2="-328" gradientUnits="userSpaceOnUse"><stop stopColor="#3B82F6" stopOpacity="0.01" /><stop offset="1" stopColor="#3B82F6" stopOpacity="0.2" /></linearGradient></defs>
          {[[-190, -106], [126, -224], [238, 96], [-68, 246], [40, 154]].map(([cx, cy], index) => (
            <g key={`${cx}-${cy}`}>
              {!still && <motion.circle cx={cx} cy={cy} r="9" fill="#3B82F6" opacity="0.16" animate={{ scale: [0.7, 1.5, 0.7], opacity: [0.1, 0.28, 0.1] }} transition={{ duration: 2.4 + index * 0.3, repeat: Infinity, ease: "easeInOut" }} style={{ transformOrigin: `${cx}px ${cy}px` }} />}
              <circle cx={cx} cy={cy} r="2.5" fill="#93C5FD" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
