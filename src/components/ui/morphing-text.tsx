import React, { useCallback, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const morphTime = 1.5;
const cooldownTime = 0.5;

const useMorphingText = (texts: string[]) => {
  const textIndexRef = useRef(0);
  const morphRef = useRef(0);
  const cooldownRef = useRef(0);
  const timeRef = useRef(new Date());

  const text1Ref = useRef<HTMLSpanElement>(null);
  const text2Ref = useRef<HTMLSpanElement>(null);

  const setStyles = useCallback(
    (fraction: number) => {
      const [current1, current2] = [text1Ref.current, text2Ref.current];
      if (!current1 || !current2) return;

      current2.style.filter = `blur(${Math.min(8 / fraction - 8, 100)}px)`;
      current2.style.opacity = `${Math.pow(fraction, 0.4) * 100}%`;

      const invertedFraction = 1 - fraction;
      current1.style.filter = `blur(${Math.min(
        8 / invertedFraction - 8,
        100,
      )}px)`;
      current1.style.opacity = `${Math.pow(invertedFraction, 0.4) * 100}%`;

      current1.textContent = texts[textIndexRef.current % texts.length];
      current2.textContent = texts[(textIndexRef.current + 1) % texts.length];
    },
    [texts],
  );

  const doMorph = useCallback(() => {
    morphRef.current -= cooldownRef.current;
    cooldownRef.current = 0;

    let fraction = morphRef.current / morphTime;

    if (fraction > 1) {
      cooldownRef.current = cooldownTime;
      fraction = 1;
    }

    setStyles(fraction);

    if (fraction === 1) {
      textIndexRef.current++;
    }
  }, [setStyles]);

  const doCooldown = useCallback(() => {
    morphRef.current = 0;
    const [current1, current2] = [text1Ref.current, text2Ref.current];
    if (current1 && current2) {
      current2.style.filter = "none";
      current2.style.opacity = "100%";
      current1.style.filter = "none";
      current1.style.opacity = "0%";
    }
  }, []);

  useEffect(() => {
    let animationFrameId: number;

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      const newTime = new Date();
      const dt = (newTime.getTime() - timeRef.current.getTime()) / 1000;
      timeRef.current = newTime;

      cooldownRef.current -= dt;

      if (cooldownRef.current <= 0) doMorph();
      else doCooldown();
    };

    animate();
    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [doMorph, doCooldown]);

  return { text1Ref, text2Ref };
};

interface MorphingTextProps {
  className?: string;
  texts: string[];
}

const Texts: React.FC<Pick<MorphingTextProps, "texts">> = ({ texts }) => {
  const { text1Ref, text2Ref } = useMorphingText(texts);
  return (
    <>
      <span
        className="absolute inset-x-0 top-0 m-auto inline-block w-full"
        ref={text1Ref}
      />
      <span
        className="absolute inset-x-0 top-0 m-auto inline-block w-full"
        ref={text2Ref}
      />
    </>
  );
};

const SvgFilters: React.FC = () => (
  <svg
    id="filters"
    className="fixed h-0 w-0"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <filter id="threshold">
        <feColorMatrix
          in="SourceGraphic"
          type="matrix"
          values="1 0 0 0 0
                  0 1 0 0 0
                  0 0 1 0 0
                  0 0 0 255 -140"
        />
      </filter>
    </defs>
  </svg>
);

export const MorphingText: React.FC<MorphingTextProps> = ({
  texts,
  className,
}) => (
  <div
    className={cn(
      "relative mx-auto h-16 w-full max-w-3xl text-center font-sans text-[40pt] leading-none font-bold filter-[url(#threshold)_blur(0.6px)] md:h-24 lg:text-[6rem]",
      className,
    )}
  >
    <Texts texts={texts} />
    <SvgFilters />
  </div>
);

interface LiquidMorphTextProps {
  text: string;
  className?: string;
  durationMs?: number;
  align?: "left" | "center" | "right";
  disabled?: boolean;
}

/**
 * Controlled liquid-morph text transition for single track titles, artist names,
 * and synced lyric lines. Applies the gooey threshold SVG filter ONLY during the
 * active transition so resting text renders razor-sharp.
 */
export const LiquidMorphText: React.FC<LiquidMorphTextProps> = ({
  text,
  className,
  durationMs = 650,
  align = "left",
  disabled = false,
}) => {
  const rawId = useId();
  const filterId = `semruk-morph-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [prevText, setPrevText] = useState(text);
  const [currText, setCurrText] = useState(text);
  const [isMorphing, setIsMorphing] = useState(false);

  const prevRef = useRef<HTMLSpanElement>(null);
  const currRef = useRef<HTMLSpanElement>(null);
  const latestTextRef = useRef(text);

  useEffect(() => {
    if (text === latestTextRef.current) return;

    const outgoing = latestTextRef.current;
    latestTextRef.current = text;

    if (disabled) {
      setPrevText(text);
      setCurrText(text);
      setIsMorphing(false);
      return;
    }

    setPrevText(outgoing);
    setCurrText(text);
    setIsMorphing(true);

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const raw = Math.min(1, Math.max(0.001, elapsed / durationMs));
      const inv = Math.max(0.001, 1 - raw);

      if (prevRef.current && currRef.current) {
        if (raw >= 1) {
          prevRef.current.style.opacity = "0";
          prevRef.current.style.filter = "none";
          currRef.current.style.opacity = "1";
          currRef.current.style.filter = "none";
        } else {
          currRef.current.style.filter = `blur(${Math.min(6.5 / raw - 6.5, 24)}px)`;
          currRef.current.style.opacity = String(Math.pow(raw, 0.42));

          prevRef.current.style.filter = `blur(${Math.min(6.5 / inv - 6.5, 24)}px)`;
          prevRef.current.style.opacity = String(Math.pow(inv, 0.42));
        }
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setIsMorphing(false);
        setPrevText(text);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [text, durationMs, disabled]);

  const alignClass =
    align === "center"
      ? "text-center"
      : align === "right"
        ? "text-right"
        : "text-left";

  return (
    <div
      className={cn("relative w-full overflow-hidden", alignClass, className)}
      style={{
        filter: isMorphing ? `url(#${filterId}) blur(0.4px)` : "none",
      }}
    >
      {/* Hidden sizing twin so container preserves crisp multi-line height */}
      <span aria-hidden="true" className="invisible block w-full select-none">
        {currText || "\u00A0"}
      </span>

      {isMorphing && (
        <span
          ref={prevRef}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 block w-full will-change-[filter,opacity]",
            alignClass,
          )}
        >
          {prevText}
        </span>
      )}

      <span
        ref={currRef}
        className={cn(
          "absolute inset-0 block w-full will-change-[filter,opacity]",
          alignClass,
        )}
      >
        {currText}
      </span>

      {!disabled && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed h-0 w-0"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <filter id={filterId}>
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="1 0 0 0 0
                        0 1 0 0 0
                        0 0 1 0 0
                        0 0 0 255 -140"
              />
            </filter>
          </defs>
        </svg>
      )}
    </div>
  );
};
