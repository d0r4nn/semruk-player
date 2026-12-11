import { motion } from "framer-motion";
import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const getRandomHeights = (bars: number) =>
  Array.from({ length: bars }, () => Math.random() * 0.8 + 0.2);

export interface MusicToggleButtonProps {
  isPlaying?: boolean;
  onToggle?: () => void;
  size?: "sm" | "md";
  className?: string;
  title?: string;
}

const Skiper25 = () => {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <MusicToggleButton />
    </div>
  );
};

export { Skiper25 };

export const MusicToggleButton: React.FC<MusicToggleButtonProps> = ({
  isPlaying: controlledIsPlaying,
  onToggle,
  size = "md",
  className,
  title = "Nakarattan önizle",
}) => {
  const bars = 5;
  const [internalPlaying, setInternalPlaying] = useState(false);
  const isPlaying =
    controlledIsPlaying !== undefined ? controlledIsPlaying : internalPlaying;

  const [heights, setHeights] = useState<number[]>(() =>
    isPlaying ? getRandomHeights(bars) : Array(bars).fill(0.18),
  );

  useEffect(() => {
    if (isPlaying) {
      setHeights(getRandomHeights(bars));
      const waveformIntervalId = setInterval(() => {
        setHeights(getRandomHeights(bars));
      }, 110);

      return () => {
        clearInterval(waveformIntervalId);
      };
    }
    setHeights(Array(bars).fill(0.18));
  }, [isPlaying]);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onToggle) {
      onToggle();
      return;
    }
    setInternalPlaying((prev) => !prev);
  };

  const isSmall = size === "sm";

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      title={title}
      aria-label={title}
      aria-pressed={isPlaying}
      initial={false}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: "spring", stiffness: 420, damping: 24 }}
      className={cn(
        "relative flex cursor-pointer items-center justify-center rounded-full border transition-colors",
        isSmall ? "h-8 px-2.5" : "h-9 px-3",
        isPlaying
          ? "border-[#2A2A2A] bg-[#1C1C20] text-[#1ED760]"
          : "border-[#2A2A2A] bg-[#1C1C20] text-[#8A8882] hover:border-[#3D3D42] hover:text-[#F2F0EA]",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center justify-center",
          isSmall ? "h-[14px] gap-[3px]" : "h-[18px] gap-1",
        )}
      >
        {heights.map((height, index) => (
          <motion.div
            key={index}
            className="w-[2px] rounded-full bg-current"
            initial={{ height: 3 }}
            animate={{
              height: isPlaying
                ? Math.max(4, height * (isSmall ? 12 : 16))
                : index % 2 === 0
                  ? isSmall
                    ? 5
                    : 6
                  : isSmall
                    ? 9
                    : 11,
            }}
            transition={{
              type: "spring",
              stiffness: 320,
              damping: 14,
            }}
          />
        ))}
      </div>
    </motion.button>
  );
};
