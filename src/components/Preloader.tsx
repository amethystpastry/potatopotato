"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";

const subscribe = () => () => {};

// The ink goat SVG paints itself in about 2.9s (see its own <style>); hold a beat, then lift.
const DRAW_MS = 3300;

export default function Preloader() {
  const firstVisit = useSyncExternalStore(subscribe, () => !sessionStorage.getItem("amethyst-loaded"), () => false);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const show = firstVisit && !done;

  // Lock scrolling while the preloader is up; start anyway if the drawing is slow to arrive.
  useEffect(() => {
    if (!firstVisit) return;
    document.documentElement.style.overflow = "hidden";
    const fallback = setTimeout(() => setStarted(true), 1500);
    return () => clearTimeout(fallback);
  }, [firstVisit]);

  useEffect(() => {
    if (!firstVisit || !started) return;
    const timer = setTimeout(() => {
      setDone(true);
      sessionStorage.setItem("amethyst-loaded", "1");
      document.documentElement.style.overflow = "";
      window.dispatchEvent(new Event("amethyst:loaded")); // the homepage slideshow waits for this
    }, DRAW_MS);
    return () => clearTimeout(timer);
  }, [firstVisit, started]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[100] bg-[#f7f2e9] text-[#16110f] flex flex-col items-center justify-center gap-5 md:gap-7"
          exit={{ y: "-100%" }}
          transition={{ duration: 1, ease: [0.76, 0, 0.24, 1] }}
        >
          {/* Chinese New Year 2027: an ink-brush goat and the character 羊 that trace themselves stroke by stroke */}
          <Image
            src="/images/brand/cny-goat-ink.svg"
            alt="Ink-brush drawing of a leaping goat with the character 羊, for the Year of the Goat"
            width={1000}
            height={1308}
            priority
            unoptimized
            onLoad={() => setStarted(true)}
            className="h-[min(52svh,460px)] w-auto"
          />
          <motion.div
            className="flex flex-col items-center gap-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <Image
              src="/images/brand/logo-mark.png"
              alt="Amethyst Pastry & Cakes"
              width={1091}
              height={417}
              priority
              className="w-[150px] md:w-[190px] h-auto"
            />
            <p className="text-[0.62rem] tracking-[0.34em] uppercase text-[#a81b1f]">Year of the Goat · 2027</p>
          </motion.div>
          {started && (
            <motion.div
              className="absolute bottom-0 left-0 h-[2px] bg-[#a81b1f]"
              initial={{ width: "0%" }}
              animate={{ width: "100%" }}
              transition={{ duration: DRAW_MS / 1000, ease: "linear" }}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
