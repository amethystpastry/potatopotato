"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { site } from "@/data/site";
import { T, useT } from "@/lib/i18n";

const whatsappHref = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent("Hi Amethyst! I'd like to place an order.")}`;

const AUTOPLAY_MS = 6000;
const ease = [0.22, 1, 0.36, 1] as const;
const greenBtn = "btn btn-compact bg-[#25D366] text-white hover:bg-[#1EBE5A]";

// Plum-blossom petals drifting across the Chinese New Year slide (positions are % of the scene).
const petals = [
  { left: "6%", size: 11, delay: 0, duration: 9, drift: 46 },
  { left: "22%", size: 8, delay: 3.2, duration: 11, drift: -30 },
  { left: "41%", size: 12, delay: 1.4, duration: 10, drift: 38 },
  { left: "58%", size: 9, delay: 5.1, duration: 12, drift: -44 },
  { left: "73%", size: 13, delay: 2.3, duration: 9.5, drift: 30 },
  { left: "88%", size: 8, delay: 6.4, duration: 11.5, drift: -36 },
  { left: "33%", size: 7, delay: 7.6, duration: 13, drift: 24 },
  { left: "66%", size: 10, delay: 8.8, duration: 10.5, drift: -22 },
];

// Slide 1 · Chinese New Year 2027 (Year of the Goat): the pineapple tart tin.
function CnyScene() {
  return (
    <div className="relative aspect-[1.14/1] w-[min(86vw,40svh)] md:w-[min(100%,70svh,640px)]">
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 1.1, delay: 0.15, ease }}
        className="absolute inset-0 flex items-center justify-center"
      >
        <Image
          src="/images/hero/cny-pineapple-tin.webp"
          alt="Amethyst pineapple tarts in a teal tin, with the red plum-blossom lid and gift box"
          width={1089}
          height={956}
          priority
          sizes="(max-width: 768px) 86vw, 640px"
          className="w-full h-auto drop-shadow-[0_40px_45px_rgba(40,0,10,0.6)]"
          draggable={false}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
        animate={{ opacity: 1, scale: 1, rotate: -8 }}
        transition={{ duration: 0.9, delay: 0.6, ease }}
        className="absolute left-[-2%] top-[-2%] flex h-[20%] aspect-square flex-col items-center justify-center rounded-full border border-[#f3d38a]/80 bg-[#7a0f14]/75 text-[#f3d38a] shadow-[0_10px_30px_rgba(40,0,10,0.45)] backdrop-blur-sm"
        aria-hidden
      >
        <span className="font-display text-[clamp(0.95rem,2.6vw,1.6rem)] leading-none">羊年</span>
        <span className="mt-1 text-[clamp(0.45rem,1.1vw,0.62rem)] tracking-[0.3em] leading-none">2027</span>
      </motion.div>

      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {petals.map((p, i) => (
          <span
            key={i}
            className="cny-petal-track"
            style={{ left: p.left, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s`, ["--drift" as string]: `${p.drift}px` }}
          >
            <span className="cny-petal" style={{ width: p.size, height: p.size }} />
          </span>
        ))}
      </div>
    </div>
  );
}

type Box = { src: string; alt: string; left: string; top: string; width: string; z: number };

// Slide 2 · staggered cluster of red lacquer gift boxes (positions are % of the cluster frame).
const boxes: Box[] = [
  { src: "/images/hero/red-box-pineapple-pastries.webp", alt: "Pineapple pastries in a red lacquer box", left: "7%", top: "-6%", width: "46%", z: 1 },
  { src: "/images/hero/red-box-mixed-crackers.webp", alt: "Assorted crackers in a red lacquer box", left: "51%", top: "6%", width: "44%", z: 2 },
  { src: "/images/hero/red-box-sesame-crackers.webp", alt: "Sesame crackers in a red lacquer box", left: "-2%", top: "38%", width: "46%", z: 3 },
  { src: "/images/hero/red-box-sesame-balls.webp", alt: "Sesame balls in a red lacquer box", left: "53%", top: "44%", width: "46%", z: 4 },
];

function PastryCluster() {
  return (
    <div className="relative aspect-[1.15/1] w-[min(84vw,40svh)] md:w-[min(100%,70svh,620px)]">
      {boxes.map((b, i) => (
        <motion.div
          key={b.src}
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.1 + i * 0.12, ease }}
          className="absolute"
          style={{ left: b.left, top: b.top, width: b.width, zIndex: b.z }}
        >
          <Image
            src={b.src}
            alt={b.alt}
            width={1254}
            height={1254}
            sizes="(max-width: 768px) 40vw, 300px"
            className="w-full h-auto drop-shadow-[0_40px_50px_rgba(40,0,10,0.55)]"
            draggable={false}
          />
        </motion.div>
      ))}
    </div>
  );
}

// Slide 3 · celebration cakes.
function CakeTrio() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.1, delay: 0.15, ease }}
      className="w-[min(94vw,56svh)] md:w-[min(100%,96svh,760px)]"
    >
      <Image
        src="/images/hero/celebration-cakes-trio.webp"
        alt="Three celebration cakes: blue floral drip, white chocolate rose drip and a red petal gown cake"
        width={1672}
        height={941}
        sizes="(max-width: 768px) 94vw, 760px"
        className="w-full h-auto drop-shadow-[0_40px_50px_rgba(20,30,60,0.35)]"
        draggable={false}
      />
    </motion.div>
  );
}

type Slide = {
  key: string;
  background: string;
  light: boolean;
  eyebrow: [string, string];
  title: [string, string];
  sub: [string, string];
  href: string;
  cta: [string, string];
  Visual: () => React.ReactNode;
};

const slides: Slide[] = [
  {
    key: "cny",
    background: "/images/hero/crimson-new-year-backdrop-with-purple-accents-1.jpg",
    light: true,
    eyebrow: ["Chinese New Year 2027 · Year of the Goat", "2027 羊年新春 · 贺年礼品"],
    title: ["Signature Pineapple Tarts", "招牌黄梨球"],
    sub: [
      "Buttery, melt-in-the-mouth pastry around slow-cooked pineapple jam, baked golden and packed in our red plum-blossom tin. From S$32 a tin.",
      "牛油酥皮包裹慢火熬制的黄梨馅，烤至金黄，装进红梅礼罐，入口即化。每罐 S$32 起。",
    ],
    href: "#cny-shop",
    cta: ["Shop CNY goodies", "选购新春年饼"],
    Visual: CnyScene,
  },
  {
    key: "pastries",
    background: "/images/hero/crimson-new-year-plum-blossoms-4.jpg",
    light: true,
    eyebrow: ["Heritage recipes · Keepsake boxes", "传承古早味 · 精美礼盒"],
    title: ["Festive Pastries", "节庆糕点"],
    sub: [
      "Love letters, butter slices, cookies and crisps baked in small batches, packed for gifting and the reunion table.",
      "蛋卷、薄脆、饼干与脆片，小批量烘焙，送礼或团圆饭桌皆宜。",
    ],
    href: "/pastries",
    cta: ["See all pastries", "查看全部糕点"],
    Visual: PastryCluster,
  },
  {
    key: "cakes",
    background: "/images/hero/powder-blue-bakery-hero-backdrop-1.jpg",
    light: false,
    eyebrow: ["Handcrafted · Made to order", "纯手工 · 按单订制"],
    title: ["Celebration Cakes", "庆典蛋糕"],
    sub: [
      "Fresh florals, character cakes and hand-sculpted showpieces, baked for your date and finished with your message.",
      "鲜花蛋糕、卡通造型与手工雕塑蛋糕，按您的日期新鲜烘焙，并写上您的祝福。",
    ],
    href: "/cakes",
    cta: ["See all cakes", "查看全部蛋糕"],
    Visual: CakeTrio,
  },
];

export default function HeroShowcase() {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false); // false while the first-visit preloader covers the page
  const [offset, setOffset] = useState(0);
  const slide = slides[index];
  const H = index === 0 ? "h1" : "h2";

  // The hero fills the screen below the announcement bar and header.
  useEffect(() => {
    const measure = () => {
      if (ref.current) setOffset(Math.round(ref.current.getBoundingClientRect().top + window.scrollY));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const start = () => setReady(true);
    if (sessionStorage.getItem("amethyst-loaded")) {
      start();
      return;
    }
    window.addEventListener("amethyst:loaded", start);
    const fallback = setTimeout(start, 7000);
    return () => {
      window.removeEventListener("amethyst:loaded", start);
      clearTimeout(fallback);
    };
  }, []);

  // Slides play on their own; the timer restarts whenever the slide changes.
  useEffect(() => {
    if (paused || !ready) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % slides.length), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [index, paused, ready]);

  const go = useCallback((i: number) => setIndex(i), []);

  return (
    <section
      ref={ref}
      className="relative overflow-hidden min-h-[560px]"
      style={{ height: `calc(100svh - ${offset}px)` }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
    >
      {/* Backgrounds cross-fade */}
      {slides.map((s, i) => (
        <motion.div
          key={s.key}
          className="absolute inset-0"
          initial={false}
          animate={{ opacity: i === index ? 1 : 0 }}
          transition={{ duration: 1, ease }}
        >
          <Image src={s.background} alt="" fill priority={i === 0} sizes="100vw" className="object-cover" />
          {s.light && <div className="absolute inset-0 bg-gradient-to-r from-black/35 via-black/10 to-transparent" />}
        </motion.div>
      ))}

      <AnimatePresence mode="wait">
        <motion.div
          key={slide.key}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease }}
          className="absolute inset-0 z-10"
        >
          <div className="h-full mx-auto max-w-7xl px-5 sm:px-6 lg:px-8 pt-8 pb-16 md:pt-6 md:pb-20 flex flex-col md:grid md:grid-cols-[0.9fr_1.1fr] md:items-center gap-6 md:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease }}
              className="text-center md:text-left max-w-md mx-auto md:mx-0"
            >
              <p className={`eyebrow mb-3 md:mb-4 ${slide.light ? "!text-white/80" : "!text-amethyst-deep/70"}`}>{t(...slide.eyebrow)}</p>
              <H className={`font-display text-3xl md:text-4xl lg:text-5xl leading-tight ${slide.light ? "text-white" : "text-amethyst-deep"}`}>
                {t(...slide.title)}
              </H>
              <p className={`mt-3 md:mt-5 text-sm md:text-base leading-relaxed ${slide.light ? "text-white/85" : "text-ink/75"}`}>{t(...slide.sub)}</p>
              <div className="mt-5 md:mt-8 flex flex-wrap gap-3 justify-center md:justify-start">
                <Link href={slide.href} className={`btn btn-compact ${slide.light ? "btn-white" : "btn-primary"}`}>{t(...slide.cta)}</Link>
                <a href={whatsappHref} target="_blank" rel="noreferrer" className={greenBtn}><T en="WhatsApp us" zh="WhatsApp 联系我们" /></a>
              </div>
            </motion.div>
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <slide.Visual />
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Slide picker: the active bar fills as its turn runs out */}
      <div className="absolute bottom-9 inset-x-0 z-20 flex justify-center gap-2.5">
        {slides.map((s, i) => (
          <button
            key={s.key}
            onClick={() => go(i)}
            aria-label={t(`Show slide ${i + 1}: ${s.title[0]}`, `显示第 ${i + 1} 张：${s.title[1]}`)}
            aria-current={i === index}
            className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-500 ${i === index ? "w-12" : "w-5"} ${slide.light ? "bg-white/35" : "bg-amethyst-deep/25"}`}
          >
            {i === index && (
              <span
                key={`${index}-${paused}-${ready}`}
                className={`hero-progress absolute inset-y-0 left-0 rounded-full ${slide.light ? "bg-white" : "bg-amethyst-deep"}`}
                style={{ animationDuration: `${AUTOPLAY_MS}ms`, animationPlayState: paused || !ready ? "paused" : "running" }}
              />
            )}
          </button>
        ))}
      </div>

      <div className={`absolute bottom-2 inset-x-0 z-10 flex justify-center animate-bounce ${slide.light ? "text-white/70" : "text-amethyst-deep/60"}`}>
        <ChevronDown size={20} strokeWidth={1.5} />
      </div>
    </section>
  );
}
