import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
} from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { cn } from "@/lib/utils";

export interface CardSwipeItem {
  id: string;
  deckUid?: string;
  src: string;
  alt: string;
  title?: string;
  artist?: string;
  album?: string;
  tag?: string;
  accentColor?: string;
}

export interface InfiniteSwipeDeckHandle {
  swipe: (direction: "left" | "right") => void;
}

interface InfiniteSwipeDeckProps {
  items: CardSwipeItem[];
  onSwipeLeftLike: (item: CardSwipeItem) => void;
  onSwipeRightPass: (item: CardSwipeItem) => void;
  onDragProgress?: (progress: number) => void;
  renderSlideTopRight?: (item: CardSwipeItem, isFront: boolean) => React.ReactNode;
  renderSlideFooter?: (item: CardSwipeItem, isFront: boolean) => React.ReactNode;
  className?: string;
}

const SWIPE_DISTANCE_THRESHOLD = 110;
const SWIPE_VELOCITY_THRESHOLD = 550;

interface FrontDraggableCardProps {
  item: CardSwipeItem;
  forcedExit: "left" | "right" | null;
  onCommitSwipe: (direction: "left" | "right") => void;
  onDragProgress?: (progress: number) => void;
  renderSlideTopRight?: (item: CardSwipeItem, isFront: boolean) => React.ReactNode;
  renderSlideFooter?: (item: CardSwipeItem, isFront: boolean) => React.ReactNode;
}

const FrontDraggableCard: React.FC<FrontDraggableCardProps> = ({
  item,
  forcedExit,
  onCommitSwipe,
  onDragProgress,
  renderSlideTopRight,
  renderSlideFooter,
}) => {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-14, 0, 14]);
  const likeStampOpacity = useTransform(x, [-130, -35, 0], [1, 0.35, 0]);
  const passStampOpacity = useTransform(x, [0, 35, 130], [0, 0.35, 1]);

  useMotionValueEvent(x, "change", (latest) => {
    const clamped = Math.max(-1, Math.min(1, latest / 150));
    onDragProgress?.(clamped);
  });

  useEffect(() => {
    return () => {
      onDragProgress?.(0);
    };
  }, [onDragProgress]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (
      info.offset.x <= -SWIPE_DISTANCE_THRESHOLD ||
      info.velocity.x <= -SWIPE_VELOCITY_THRESHOLD
    ) {
      onCommitSwipe("left");
      return;
    }
    if (
      info.offset.x >= SWIPE_DISTANCE_THRESHOLD ||
      info.velocity.x >= SWIPE_VELOCITY_THRESHOLD
    ) {
      onCommitSwipe("right");
      return;
    }
    onDragProgress?.(0);
  };

  return (
    <motion.div
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      whileDrag={{ cursor: "grabbing", scale: 1.015 }}
      initial={{ scale: 0.955, y: 12, opacity: 0.85 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={{
        x: forcedExit === "right" ? 520 : -520,
        rotate: forcedExit === "right" ? 18 : -18,
        opacity: 0,
        transition: { duration: 0.24, ease: "easeIn" },
      }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className="absolute inset-0 z-30 cursor-grab select-none overflow-hidden rounded-2xl border border-[#32323A] bg-[#16161B] shadow-xl touch-pan-y"
    >
      <div className="flex h-full w-full flex-col">
        <div className="relative flex-1 overflow-hidden bg-[#222226]">
          <img
            src={item.src}
            alt={item.alt}
            draggable={false}
            decoding="async"
            loading="eager"
            className="pointer-events-none h-full w-full object-cover"
          />

          {item.tag && (
            <div className="absolute left-3 top-3 rounded-full border border-[#2A2A32] bg-[#151519] px-2.5 py-0.5 text-[11px] font-medium text-[#8E8C86]">
              {item.tag}
            </div>
          )}

          {renderSlideTopRight && (
            <div
              className="absolute right-3 top-3 z-20"
              onPointerDownCapture={(e) => e.stopPropagation()}
            >
              {renderSlideTopRight(item, true)}
            </div>
          )}

          {/* Left Drag Stamp -> KALP / BEĞEN */}
          <motion.div
            style={{ opacity: likeStampOpacity }}
            className="pointer-events-none absolute left-4 bottom-4 rounded-lg border border-[#F4F2EC] bg-[#111114]/90 px-3 py-1 text-xs font-bold tracking-wider text-[#F4F2EC]"
          >
            ♥ BEĞEN
          </motion.div>

          {/* Right Drag Stamp -> ÇARPI / GEÇ */}
          <motion.div
            style={{ opacity: passStampOpacity }}
            className="pointer-events-none absolute right-4 bottom-4 rounded-lg border border-[#3A3A42] bg-[#111114]/90 px-3 py-1 text-xs font-bold tracking-wider text-[#8E8C86]"
          >
            ✕ GEÇ
          </motion.div>
        </div>

        <div className="border-t border-[#26262C] bg-[#16161B] p-4">
          {item.title && (
            <h3 className="truncate text-[17px] font-bold tracking-[-0.02em] text-[#F4F2EC]">
              {item.title}
            </h3>
          )}
          {item.artist && (
            <p className="mt-0.5 truncate text-xs text-[#8E8C86]">
              {item.artist}
              {item.album ? ` • ${item.album}` : ""}
            </p>
          )}
          {renderSlideFooter && (
            <div className="mt-3 border-t border-[#26262C] pt-2.5">
              {renderSlideFooter(item, true)}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export const InfiniteSwipeDeck = forwardRef<
  InfiniteSwipeDeckHandle,
  InfiniteSwipeDeckProps
>(
  (
    {
      items,
      onSwipeLeftLike,
      onSwipeRightPass,
      onDragProgress,
      renderSlideTopRight,
      renderSlideFooter,
      className,
    },
    ref,
  ) => {
    const [exitingDirection, setExitingDirection] = useState<
      "left" | "right" | null
    >(null);
    const [pendingRemoveUid, setPendingRemoveUid] = useState<string | null>(
      null,
    );

    const visibleCards = items.slice(0, 3);
    const frontCard = visibleCards[0];

    const commitSwipe = (direction: "left" | "right") => {
      if (!frontCard) return;
      const uid = frontCard.deckUid ?? frontCard.id;
      if (pendingRemoveUid === uid) return;

      setExitingDirection(direction);
      setPendingRemoveUid(uid);
      onDragProgress?.(0);

      // Update store on next microtask so AnimatePresence exit receives exitingDirection
      requestAnimationFrame(() => {
        if (direction === "left") {
          onSwipeLeftLike(frontCard);
        } else {
          onSwipeRightPass(frontCard);
        }
        setPendingRemoveUid(null);
      });
    };

    useImperativeHandle(ref, () => ({
      swipe: commitSwipe,
    }));

    return (
      <div
        className={cn(
          "relative h-[380px] w-[286px] select-none",
          className,
        )}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {visibleCards
            .slice()
            .reverse()
            .map((item) => {
              const key = item.deckUid ?? item.id;
              const stackIndex = visibleCards.findIndex(
                (v) => (v.deckUid ?? v.id) === key,
              );

              if (stackIndex === 0) {
                return (
                  <FrontDraggableCard
                    key={key}
                    item={item}
                    forcedExit={exitingDirection}
                    onCommitSwipe={commitSwipe}
                    onDragProgress={onDragProgress}
                    renderSlideTopRight={renderSlideTopRight}
                    renderSlideFooter={renderSlideFooter}
                  />
                );
              }

              return (
                <motion.div
                  key={key}
                  initial={{
                    scale: 0.88,
                    y: 26,
                    opacity: 0,
                  }}
                  animate={{
                    scale: 1 - stackIndex * 0.045,
                    y: stackIndex * 11,
                    opacity: 1 - stackIndex * 0.2,
                  }}
                  transition={{ type: "spring", stiffness: 280, damping: 26 }}
                  style={{ zIndex: 20 - stackIndex }}
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl border border-[#26262C] bg-[#151519]"
                >
                  <div className="flex h-full w-full flex-col">
                    <div className="relative flex-1 overflow-hidden bg-[#222226]">
                      <img
                        src={item.src}
                        alt={item.alt}
                        decoding="async"
                        loading="eager"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="border-t border-[#26262C] bg-[#151519] p-4">
                      <p className="truncate text-[17px] font-bold text-[#F4F2EC]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#8E8C86]">
                        {item.artist}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
        </AnimatePresence>
      </div>
    );
  },
);

InfiniteSwipeDeck.displayName = "InfiniteSwipeDeck";

const Skiper48 = () => {
  return <div className="flex h-full w-full items-center justify-center" />;
};

export { Skiper48 };
