import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface TrackTransitionTextProps {
  text: string;
  className?: string;
}

/**
 * Crisp editorial text transition on track changes without SVG alpha-threshold
 * crunch on small UI typography. Ensures Turkish ascenders (İ, Ş, Ğ) never clip.
 */
export const TrackTransitionText: React.FC<TrackTransitionTextProps> = ({
  text,
  className,
}) => {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden py-[2px] text-left font-semibold leading-[1.25] tracking-[-0.02em] text-[#F2F0EA]",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={text}
          initial={reducedMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="block truncate"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </div>
  );
};
