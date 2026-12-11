import React, { useState } from "react";
import { cn } from "@/lib/utils";

interface CoverSquareProps {
  src?: string;
  alt: string;
  size?: number;
  rounded?: string;
  className?: string;
}

export const CoverSquare: React.FC<CoverSquareProps> = ({
  src,
  alt,
  size = 48,
  rounded = "rounded-lg",
  className,
}) => {
  const [hasError, setHasError] = useState(false);
  const initial = (alt.trim().charAt(0) || "S").toLocaleUpperCase("tr-TR");

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border border-[#2A2A2A] bg-[#222222]",
        rounded,
        className,
      )}
    >
      {src && !hasError ? (
        <img
          src={src}
          alt={alt}
          onError={() => setHasError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-bold text-[#8A8882] select-none">{initial}</span>
      )}
    </div>
  );
};
