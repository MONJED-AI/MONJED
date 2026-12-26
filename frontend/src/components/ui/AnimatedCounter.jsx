import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { EASE_COMMAND } from "../../lib/motion.js";

export default function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  duration = 1.1,
  className = "",
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const reduced = useReducedMotion();
  const numeric = Number(value) || 0;
  const [display, setDisplay] = useState(reduced ? numeric : 0);

  useEffect(() => {
    if (!inView || reduced) return;
    const controls = animate(0, numeric, {
      duration,
      ease: EASE_COMMAND,
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [inView, numeric, duration, reduced]);

  const activeValue = reduced ? numeric : display;
  const formatted =
    decimals > 0
      ? activeValue.toFixed(decimals)
      : Math.round(activeValue).toLocaleString();

  return (
    <span ref={ref} className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
