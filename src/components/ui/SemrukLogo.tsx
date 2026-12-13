import React, { useId } from "react";

interface SemrukLogoProps {
  className?: string;
}

export const SemrukLogo: React.FC<SemrukLogoProps> = ({
  className = "h-5 w-5",
}) => {
  const uid = useId().replace(/:/g, "");
  const baseId = `oqBase-${uid}`;
  const strokeId = `oqStroke-${uid}`;
  const quillId = `oqQuill-${uid}`;
  const coralId = `oqCoral-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id={baseId}
          x1="16"
          y1="16"
          x2="104"
          y2="104"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1A2033" />
          <stop offset="100%" stopColor="#0B0E17" />
        </linearGradient>
        <linearGradient
          id={strokeId}
          x1="20"
          y1="20"
          x2="100"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="100%" stopColor="rgba(255,107,74,0.22)" />
        </linearGradient>
        <linearGradient
          id={quillId}
          x1="34"
          y1="22"
          x2="86"
          y2="98"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <radialGradient id={coralId} cx="0.35" cy="0.35" r="0.7">
          <stop offset="0%" stopColor="#FF9A7B" />
          <stop offset="55%" stopColor="#FF6B4A" />
          <stop offset="100%" stopColor="#D94426" />
        </radialGradient>
      </defs>
      <circle
        cx="60"
        cy="60"
        r="46"
        fill={`url(#${baseId})`}
        stroke={`url(#${strokeId})`}
        strokeWidth="2"
      />
      <path
        d="M77 25C57 23 39 34 39 49C39 62 54 63 63 67C71 70 72 79 62 84C52 89 39 87 33 83C41 94 60 99 75 91C87 84 89 69 78 60C69 53 54 53 51 45C48 37 59 31 72 32L67 28L77 25Z"
        fill={`url(#${quillId})`}
      />
      <path
        d="M75 26L65 34"
        stroke="#0B0E17"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="77" cy="41" r="5.5" fill={`url(#${coralId})`} />
    </svg>
  );
};
