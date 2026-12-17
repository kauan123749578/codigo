"use client";

import { useEffect } from "react";

const CARD_SEL = ".mf-panel, .mf-glass";

export function CardBeams() {
  useEffect(() => {
    const timers = new Map<HTMLElement, number>();
    const frames = new Map<HTMLElement, number>();
    let paused = false;
    let resumeTimer = 0;
    let scanTimer = 0;
    let started = false;

    function setBeam(card: HTMLElement, angle: number, opacity: number) {
      card.style.setProperty("--mf-beam-angle", `${angle}deg`);
      card.style.setProperty("--mf-beam-opacity", String(opacity));
    }

    function stopCard(card: HTMLElement) {
      const timer = timers.get(card);
      if (timer) window.clearTimeout(timer);
      const frame = frames.get(card);
      if (frame) cancelAnimationFrame(frame);
      timers.delete(card);
      frames.delete(card);
      card.style.setProperty("--mf-beam-opacity", "0");
      delete card.dataset.beamTimer;
    }

    function rand(min: number, max: number) {
      return min + Math.random() * (max - min);
    }

    function startCards() {
      const cards = [...document.querySelectorAll<HTMLElement>(CARD_SEL)].filter(
        (card) => !timers.has(card) && !frames.has(card)
      );
      if (!cards.length) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        cards.forEach((card) => {
          card.dataset.beamJs = "1";
          setBeam(card, 210, 1);
        });
        return;
      }

      const corners = [35, 125, 215, 305];
      cards.forEach((card, idx) => {
        card.dataset.beamJs = "1";
        let prevIdx = -1;

        function schedule(delay: number) {
          const id = window.setTimeout(runSweep, delay);
          timers.set(card, id);
          card.dataset.beamTimer = String(id);
        }

        function runSweep() {
          timers.delete(card);
          if (!card.isConnected) {
            stopCard(card);
            return;
          }
          if (paused) {
            schedule(700);
            return;
          }

          let nextIdx = Math.floor(Math.random() * corners.length);
          if (nextIdx === prevIdx) {
            nextIdx = (nextIdx + 1 + Math.floor(Math.random() * 3)) % corners.length;
          }
          prevIdx = nextIdx;

          const start = corners[nextIdx] + rand(-14, 14);
          const dir = Math.random() < 0.5 ? 1 : -1;
          const travel = rand(55, 110);
          const dur = rand(2400, 4200);
          const t0 = performance.now();
          setBeam(card, start, 0);

          const previous = frames.get(card);
          if (previous) cancelAnimationFrame(previous);

          function tick(now: number) {
            if (!card.isConnected) {
              stopCard(card);
              return;
            }
            if (paused) {
              setBeam(card, start, 0);
              frames.delete(card);
              schedule(700);
              return;
            }
            const p = Math.min(1, (now - t0) / dur);
            const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            const ang = start + dir * travel * e;
            let op = 1;
            if (p < 0.14) op = p / 0.14;
            else if (p > 0.7) op = Math.max(0, (1 - p) / 0.3);
            setBeam(card, ang, op);
            if (p < 1) {
              frames.set(card, requestAnimationFrame(tick));
            } else {
              frames.delete(card);
              setBeam(card, ang, 0);
              schedule(rand(1000, 3200));
            }
          }

          frames.set(card, requestAnimationFrame(tick));
        }

        schedule(350 + idx * 180 + rand(0, 800));
      });
    }

    function pauseBeams(ms: number) {
      paused = true;
      document.querySelectorAll<HTMLElement>(CARD_SEL).forEach((card) => {
        card.style.setProperty("--mf-beam-opacity", "0");
      });
      if (resumeTimer) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        resumeTimer = 0;
        paused = false;
      }, ms);
    }

    function queueScan() {
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(() => {
        scanTimer = 0;
        startCards();
        for (const card of [...timers.keys(), ...frames.keys()]) {
          if (!card.isConnected) stopCard(card);
        }
      }, 80);
    }

    started = true;
    startCards();
    const observer = new MutationObserver(queueScan);
    observer.observe(document.body, { childList: true, subtree: true });
    const onVisibility = () => {
      if (document.hidden) pauseBeams(10_000);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (!started) return;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (scanTimer) window.clearTimeout(scanTimer);
      if (resumeTimer) window.clearTimeout(resumeTimer);
      for (const card of [...document.querySelectorAll<HTMLElement>(CARD_SEL)]) {
        stopCard(card);
        delete card.dataset.beamJs;
      }
    };
  }, []);

  return null;
}
