"use client";

import { useEffect, useRef, useState } from "react";

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState<number | null>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stop: (() => void) | undefined;
    let cancelled = false;

    const fit = () => {
      const s = Math.min(window.innerWidth / 640, window.innerHeight / 480); // shrink on small windows, grow on large
      canvas.style.width = `${Math.floor(640 * s)}px`;
      canvas.style.height = `${Math.floor(480 * s)}px`;
    };
    fit();
    window.addEventListener("resize", fit);

    import("@/game/main.js").then(async (m) => {
      if (cancelled) return;
      stop = await m.start(canvas, (p: number) => setProgress(p < 1 ? p : null));
    });

    return () => {
      cancelled = true;
      window.removeEventListener("resize", fit);
      stop?.();
    };
  }, []);

  return (
    <main className="stage">
      <canvas ref={canvasRef} width={640} height={480} tabIndex={0} />
      {progress !== null && <div className="loading">LOADING… {Math.round(progress * 100)}%</div>}
    </main>
  );
}
