import { motion } from "framer-motion";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import React from "react";
import {
  Autoplay,
  EffectCoverflow,
  Navigation,
  Pagination,
} from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperClass } from "swiper/types";
import "swiper/css/effect-coverflow";
import "swiper/css/pagination";
import "swiper/css/navigation";
import "swiper/css";
import "swiper/css/effect-cards";

import { cn } from "@/lib/utils";

export interface PerspectiveCarouselItem {
  id: string;
  src: string;
  alt: string;
  title?: string;
  subtitle?: string;
  durationLabel?: string;
}

const Skiper47 = () => {
  const images: PerspectiveCarouselItem[] = [
    { id: "1", src: "", alt: "Demo 1", title: "Demo 1" },
    { id: "2", src: "", alt: "Demo 2", title: "Demo 2" },
    { id: "3", src: "", alt: "Demo 3", title: "Demo 3" },
  ];

  return (
    <div className="flex h-full w-full items-center justify-center overflow-hidden bg-transparent">
      <Carousel_001 images={images} showPagination loop={false} />
    </div>
  );
};

export { Skiper47 };

const Carousel_001 = ({
  images,
  className,
  showPagination = false,
  showNavigation = false,
  loop = false,
  autoplay = false,
  spaceBetween = 32,
  activeId,
  onActiveChange,
  onItemClick,
  renderBadge,
}: {
  images: PerspectiveCarouselItem[];
  className?: string;
  showPagination?: boolean;
  showNavigation?: boolean;
  loop?: boolean;
  autoplay?: boolean;
  spaceBetween?: number;
  activeId?: string;
  onActiveChange?: (item: PerspectiveCarouselItem, index: number) => void;
  onItemClick?: (item: PerspectiveCarouselItem, index: number) => void;
  renderBadge?: (item: PerspectiveCarouselItem, isActive: boolean) => React.ReactNode;
}) => {
  const swiperRef = React.useRef<SwiperClass | null>(null);

  const css = `
  .Carousal_001 {
    padding-top: 10px !important;
    padding-bottom: 44px !important;
  }
  .Carousal_001 .swiper-pagination-bullet {
    background: #2A2A2A;
    opacity: 1;
  }
  .Carousal_001 .swiper-pagination-bullet-active {
    background: #F2F0EA;
  }
  `;

  return (
    <motion.div
      initial={{ opacity: 0, translateY: 14 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("relative w-full max-w-4xl", className)}
    >
      <style>{css}</style>

      <Swiper
        onSwiper={(s) => {
          swiperRef.current = s;
        }}
        onSlideChange={(s) => {
          const item = images[s.realIndex];
          if (item && onActiveChange) {
            onActiveChange(item, s.realIndex);
          }
        }}
        spaceBetween={spaceBetween}
        autoplay={
          autoplay
            ? {
                delay: 2500,
                disableOnInteraction: false,
              }
            : false
        }
        effect="coverflow"
        grabCursor={true}
        centeredSlides={true}
        loop={loop && images.length > 3}
        slidesPerView={2.3}
        coverflowEffect={{
          rotate: 0,
          slideShadows: false,
          stretch: 0,
          depth: 115,
          modifier: 2.1,
        }}
        pagination={showPagination ? { clickable: true } : false}
        navigation={
          showNavigation
            ? {
                nextEl: ".skiper47-next",
                prevEl: ".skiper47-prev",
              }
            : false
        }
        className="Carousal_001"
        modules={[EffectCoverflow, Autoplay, Pagination, Navigation]}
      >
        {images.map((image, index) => {
          const isCurrent = activeId ? image.id === activeId : false;
          return (
            <SwiperSlide
              key={image.id || index}
              onClick={() => {
                if (swiperRef.current && swiperRef.current.realIndex !== index) {
                  swiperRef.current.slideTo(index);
                }
                onItemClick?.(image, index);
              }}
              className={cn(
                "!h-[290px] w-full cursor-pointer overflow-hidden rounded-2xl border bg-[#16161A] transition-colors",
                isCurrent ? "border-[#F2F0EA]/70" : "border-[#2A2A2A]",
              )}
            >
              <div className="flex h-full w-full flex-col">
                <div className="relative flex-1 overflow-hidden bg-[#222222]">
                  <img
                    className="h-full w-full object-cover"
                    src={image.src}
                    alt={image.alt}
                    loading="eager"
                  />
                  {renderBadge && (
                    <div className="absolute right-3 top-3 z-10">
                      {renderBadge(image, isCurrent)}
                    </div>
                  )}
                </div>

                {(image.title || image.subtitle) && (
                  <div className="border-t border-[#2A2A2A] bg-[#16161A] px-4 py-3">
                    <div className="flex items-center gap-2">
                      {isCurrent && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#1ED760]" />
                      )}
                      {image.title && (
                        <p className="truncate text-sm font-semibold text-[#F2F0EA]">
                          {image.title}
                        </p>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-[#8A8882]">
                      <span className="truncate">{image.subtitle}</span>
                      {image.durationLabel && (
                        <span className="shrink-0 tabular-nums">
                          {image.durationLabel}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </SwiperSlide>
          );
        })}
        {showNavigation && (
          <>
            <button
              type="button"
              aria-label="Önceki kart"
              className="skiper47-prev absolute left-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#2A2A2A] bg-[#17171A] text-[#F2F0EA] transition-colors hover:border-[#3D3D42] hover:bg-[#1E1E22]"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Sonraki kart"
              className="skiper47-next absolute right-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#2A2A2A] bg-[#17171A] text-[#F2F0EA] transition-colors hover:border-[#3D3D42] hover:bg-[#1E1E22]"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </>
        )}
      </Swiper>
    </motion.div>
  );
};

export { Carousel_001 };
