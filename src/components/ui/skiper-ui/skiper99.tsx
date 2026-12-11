import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

const Skiper99 = () => {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <div className="flex items-center gap-4">
        <ArrowIcon />
        <MenuIcon />
        <VolumeIcon />
      </div>
    </div>
  );
};

export { Skiper99 };

export const ArrowIcon = ({
  className,
  direction = "right",
}: {
  className?: string;
  direction?: "left" | "right";
}) => {
  return (
    <div
      className={cn(
        "group flex size-full cursor-pointer items-center justify-center",
        direction === "left" && "rotate-180",
        className,
      )}
    >
      <div className="relative grid cursor-pointer items-center justify-center">
        <ChevronRight className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
      </div>
    </div>
  );
};

export const MenuIcon = ({
  className,
  open,
  onToggle,
}: {
  className?: string;
  open?: boolean;
  onToggle?: () => void;
}) => {
  const [internalToggle, setInternalToggle] = useState(false);
  const toggle = open !== undefined ? open : internalToggle;

  return (
    <div
      onClick={() => (onToggle ? onToggle() : setInternalToggle((x) => !x))}
      className={cn(
        "group flex size-full cursor-pointer items-center justify-center",
        className,
      )}
    >
      <div className="relative grid size-4 cursor-pointer items-center justify-center">
        <motion.div
          animate={{ y: toggle ? 0 : "-5px", rotate: toggle ? 45 : 0 }}
          className="absolute h-0.5 w-full bg-current"
        />
        <motion.div
          animate={{ opacity: toggle ? 0 : 1 }}
          transition={{ duration: 0.1 }}
          className="absolute h-0.5 w-full bg-current"
        />
        <motion.div
          animate={{ y: toggle ? 0 : "5px", rotate: toggle ? -45 : 0 }}
          className="absolute h-0.5 w-full bg-current"
        />
      </div>
    </div>
  );
};

export const VolumeIcon = ({
  className,
  muted,
  onToggle,
}: {
  className?: string;
  muted?: boolean;
  onToggle?: () => void;
}) => {
  const [internalMuted, setInternalMuted] = useState(false);
  const isMuted = muted !== undefined ? muted : internalMuted;

  return (
    <div
      onClick={() => (onToggle ? onToggle() : setInternalMuted((x) => !x))}
      className={cn(
        "group flex size-full cursor-pointer items-center justify-center",
        className,
      )}
    >
      <motion.div
        initial={false}
        className="relative flex size-4 items-center justify-center"
        animate={{
          rotate: isMuted ? [0, -12, 4, 0] : 0,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="size-4"
        >
          <path
            fill="currentColor"
            stroke="none"
            d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"
          />
          <motion.g animate={{ opacity: isMuted ? 0.25 : 1 }}>
            <path
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke="currentColor"
              d="M16 9a5 5 0 0 1 0 6"
            />
            <path
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke="currentColor"
              d="M19.364 18.364a9 9 0 0 0 0-12.728"
            />
          </motion.g>
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="rotate-[-40deg] overflow-hidden">
            <motion.div
              animate={{ scaleY: isMuted ? 1 : 0 }}
              transition={{
                ease: "easeInOut",
                duration: isMuted ? 0.125 : 0.05,
                delay: isMuted ? 0.1 : 0,
              }}
              style={{ transformOrigin: "top" }}
              className="h-[16px] w-fit"
            >
              <div className="flex h-full w-[3px] items-center justify-center bg-[#111111]">
                <div className="h-full w-[1.5px] bg-current" />
              </div>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export const PlayPauseAnimatedIcon = ({
  isPlaying,
  className,
}: {
  isPlaying: boolean;
  className?: string;
}) => {
  return (
    <motion.div
      key={isPlaying ? "pause" : "play"}
      initial={{ scale: 0.85, opacity: 0.5 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      className={cn("flex items-center justify-center", className)}
    >
      {isPlaying ? (
        <svg viewBox="0 0 24 24" className="size-4 fill-current">
          <rect x="6" y="5" width="4" height="14" />
          <rect x="14" y="5" width="4" height="14" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-4 translate-x-[1px] fill-current">
          <path d="M7 5.5v13l11-6.5-11-6.5z" />
        </svg>
      )}
    </motion.div>
  );
};
