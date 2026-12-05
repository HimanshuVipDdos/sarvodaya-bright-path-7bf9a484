import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type HeroSlide = {
  id: string;
  image_url: string;
  link_type: string;
  link_value: string | null;
};

const AUTOPLAY_MS = 4000;

function buildHref(slide: HeroSlide): string | null {
  if (slide.link_type === "whatsapp" && slide.link_value) {
    const digits = slide.link_value.replace(/\D/g, "");
    return digits ? `https://wa.me/${digits}` : null;
  }
  if (slide.link_type === "url" && slide.link_value) {
    const v = slide.link_value.trim();
    if (!v) return null;
    return /^https?:\/\//i.test(v) ? v : `https://${v}`;
  }
  return null;
}

export function HeroSlider() {
  const { data: slides = [] } = useQuery({
    queryKey: ["hero-slides"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("hero_slides")
        .select("id, image_url, link_type, link_value")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as HeroSlide[];
    },
  });

  const count = slides.length;
  const extended = count > 1 ? [...slides, slides[0]] : slides;

  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const hoverRef = useRef(false);

  useEffect(() => {
    if (count <= 1) return;
    const timer = setInterval(() => {
      if (!hoverRef.current) {
        setIndex((i) => (i >= count ? 0 : i + 1));
      }
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [count]);

  function handleTransitionEnd() {
    if (index >= count) {
      setAnimate(false);
      setIndex(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setAnimate(true));
      });
    }
  }

  const goPrev = () => {
    if (count <= 1) return;
    setAnimate(true);
    setIndex((i) => (i <= 0 ? count - 1 : i - 1));
  };

  const goNext = () => {
    if (count <= 1) return;
    setAnimate(true);
    setIndex((i) => (i >= count ? 0 : i + 1));
  };

  if (count === 0) return null;

  return (
    <div
      className="relative w-full overflow-hidden bg-slate-950"
      onMouseEnter={() => (hoverRef.current = true)}
      onMouseLeave={() => (hoverRef.current = false)}
    >
      <div
        className="flex"
        style={{
          width: `${extended.length * 100}%`,
          transform: `translateX(-${(index * 100) / extended.length}%)`,
          transition: animate ? "transform 0.65s cubic-bezier(0.4, 0, 0.2, 1)" : "none",
          willChange: "transform",
        }}
        onTransitionEnd={handleTransitionEnd}
      >
        {extended.map((slide, i) => {
          const href = buildHref(slide);
          const img = (
            <div className="relative h-full w-full overflow-hidden bg-slate-950 flex items-center justify-center">
              <img
                src={slide.image_url}
                alt="Sarvodaya Adhyeta Banner"
                className="relative h-full w-full object-contain object-center"
                draggable={false}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "auto"}
                decoding={i === 0 ? "sync" : "async"}
              />
            </div>
          );
          return (
            <div
              key={`${slide.id}-${i}`}
              className="h-44 shrink-0 sm:h-64 md:h-80 lg:h-[360px]"
              style={{ width: `${100 / extended.length}%` }}
            >
              {href ? (
                <a href={href} target="_blank" rel="noreferrer" className="block h-full w-full">
                  {img}
                </a>
              ) : (
                img
              )}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={goPrev}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white border border-white/20 backdrop-blur-sm hover:bg-black/75 transition cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={goNext}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white border border-white/20 backdrop-blur-sm hover:bg-black/75 transition cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/40 px-2.5 py-1 backdrop-blur-xs">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => {
                  setAnimate(true);
                  setIndex(i);
                }}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  i === index % count ? "w-6 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
