import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

type Melon = { x: number; y: number; vy: number };
type Walker = { x: number; dir: number; speed: number; color: string; phase: number; bonk: number; hat: number };
type Floater = { x: number; y: number; life: number; text: string };
type Splat = { x: number; life: number };

const SHIRTS = ["#e07a7a", "#7eb6e0", "#9ddeb5", "#f3d7a1", "#c9a4e0"];

function Home() {
  const surfaceRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const saved = Number(localStorage.getItem("cantaloupe-bonk") || 0);
    if (Number.isFinite(saved)) setBest(saved);
    document.title = "Cantaloupe drop";
  }, []);

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node) return;
    const context = node.getContext("2d");
    if (!context) return;
    const surface: HTMLCanvasElement = node;
    const ink: CanvasRenderingContext2D = context;

    const state = {
      aim: 0.5,
      cool: 0,
      melons: [] as Melon[],
      walkers: SHIRTS.map((color, index) => ({
        x: 70 + index * 120,
        dir: index % 2 === 0 ? 1 : -1,
        speed: 52 + index * 10,
        color,
        phase: index * 1.3,
        bonk: 0,
        hat: 0,
      })) as Walker[],
      floaters: [] as Floater[],
      splats: [] as Splat[],
      w: 800,
      h: 640,
      score: 0,
    };

    function resize() {
      const parent = surface.parentElement;
      const w = parent?.clientWidth ?? window.innerWidth;
      const h = Math.max(520, Math.min(window.innerHeight, 860));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.floor(w * dpr);
      surface.height = Math.floor(h * dpr);
      surface.style.width = `${w}px`;
      surface.style.height = `${h}px`;
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      state.w = w;
      state.h = h;
    }

    function dropAt(clientX: number) {
      const rect = surface.getBoundingClientRect();
      const x = Math.min(state.w - 28, Math.max(28, clientX - rect.left));
      state.aim = (x - 28) / Math.max(1, state.w - 56);
      if (state.cool > 0) return;
      state.cool = 0.34;
      state.melons.push({ x, y: 78, vy: 20 });
    }

    const onPointerDown = (event: PointerEvent) => dropAt(event.clientX);
    const onPointerMove = (event: PointerEvent) => {
      const rect = surface.getBoundingClientRect();
      const x = Math.min(state.w - 28, Math.max(28, event.clientX - rect.left));
      state.aim = (x - 28) / Math.max(1, state.w - 56);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") state.aim = Math.max(0, state.aim - 0.05);
      if (event.key === "ArrowRight") state.aim = Math.min(1, state.aim + 0.05);
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (state.cool > 0) return;
        state.cool = 0.34;
        state.melons.push({ x: 28 + state.aim * (state.w - 56), y: 78, vy: 20 });
      }
    };

    resize();
    window.addEventListener("resize", resize);
    surface.addEventListener("pointerdown", onPointerDown);
    surface.addEventListener("pointermove", onPointerMove);
    window.addEventListener("keydown", onKey);

    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      frame = requestAnimationFrame(tick);
      const { w, h } = state;
      const ground = h - 36;
      const headY = ground - 62;
      state.cool = Math.max(0, state.cool - dt);
      const pace = 1 + Math.min(1.6, state.score / 20);

      for (const walker of state.walkers) {
        walker.phase += dt * 7;
        walker.x += walker.dir * walker.speed * pace * dt;
        if (walker.x < 36) walker.dir = 1;
        if (walker.x > w - 36) walker.dir = -1;
        walker.bonk = Math.max(0, walker.bonk - dt);
        walker.hat = Math.max(0, walker.hat - dt);
      }

      for (const melon of state.melons) {
        melon.vy += 1700 * dt;
        melon.y += melon.vy * dt;
      }

      const alive: Melon[] = [];
      for (const melon of state.melons) {
        let caught = false;
        if (melon.vy > 60) {
          for (const walker of state.walkers) {
            if (walker.bonk > 0.45) continue;
            const dx = melon.x - walker.x;
            const dy = melon.y - headY;
            if (dx * dx + dy * dy < 30 * 30) {
              caught = true;
              walker.bonk = 0.75;
              walker.hat = 0.9;
              state.score += 1;
              setScore(state.score);
              const stored = Number(localStorage.getItem("cantaloupe-bonk") || 0);
              const nextBest = Math.max(state.score, Number.isFinite(stored) ? stored : 0);
              localStorage.setItem("cantaloupe-bonk", String(nextBest));
              setBest(nextBest);
              state.floaters.push({ x: walker.x, y: headY - 36, life: 0.85, text: "BONK" });
              break;
            }
          }
        }
        if (caught) continue;
        if (melon.y >= ground - 10) {
          state.splats.push({ x: melon.x, life: 1.1 });
          continue;
        }
        alive.push(melon);
      }
      state.melons = alive;
      for (const floater of state.floaters) {
        floater.life -= dt;
        floater.y -= 36 * dt;
      }
      state.floaters = state.floaters.filter((floater) => floater.life > 0);
      for (const splat of state.splats) splat.life -= dt;
      state.splats = state.splats.filter((splat) => splat.life > 0);

      draw(ink, state, ground, headY);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKey);
      surface.removeEventListener("pointerdown", onPointerDown);
      surface.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#8ecae6] text-[#1c140c]">
      <div className="relative">
        <div className="pointer-events-none absolute top-3 left-4 z-10">
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Cantaloupe drop</h1>
          <p className="mt-1 text-sm">Tap to drop one off the roof. Bonk a hat.</p>
        </div>
        <div className="pointer-events-none absolute top-3 right-4 z-10 text-right">
          <p className="font-display text-4xl tabular-nums">{score}</p>
          <p className="text-xs tracking-[0.14em] uppercase">Best {best}</p>
        </div>
        <canvas ref={surfaceRef} className="block h-[100svh] w-full touch-none" aria-label="Drop cantaloupes from the roof" />
      </div>
    </main>
  );
}

function draw(ink: CanvasRenderingContext2D, state: { aim: number; melons: Melon[]; walkers: Walker[]; floaters: Floater[]; splats: Splat[]; w: number; h: number }, ground: number, headY: number) {
  const { w, h } = state;
  const sky = ink.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#9fd4ef");
  sky.addColorStop(1, "#d7efe4");
  ink.fillStyle = sky;
  ink.fillRect(0, 0, w, h);

  ink.fillStyle = "#6d5844";
  ink.fillRect(0, 64, w, ground - 64);
  for (let row = 0; row < 6; row += 1) {
    for (let col = 0; col < Math.ceil(w / 54); col += 1) {
      ink.fillStyle = (row + col) % 2 === 0 ? "#f4e2b5" : "#8ecae6";
      ink.fillRect(16 + col * 54, 92 + row * 46, 28, 22);
    }
  }
  ink.fillStyle = "#3c2e22";
  ink.fillRect(0, 58, w, 22);
  ink.fillStyle = "#cbb89a";
  ink.fillRect(0, ground, w, h - ground);
  ink.fillStyle = "#b7a484";
  ink.fillRect(0, ground, w, 8);

  for (const splat of state.splats) {
    ink.globalAlpha = Math.max(0, splat.life);
    ink.fillStyle = "#e39a3c";
    ink.beginPath();
    ink.ellipse(splat.x, ground - 4, 18, 6, 0, 0, Math.PI * 2);
    ink.fill();
    ink.globalAlpha = 1;
  }

  for (const walker of state.walkers) drawWalker(ink, walker, headY);
  for (const melon of state.melons) drawMelon(ink, melon.x, melon.y, 15);

  const aimX = 28 + state.aim * (w - 56);
  ink.globalAlpha = 0.55;
  drawMelon(ink, aimX, 48, 16);
  ink.globalAlpha = 1;
  ink.strokeStyle = "#3c2e22";
  ink.setLineDash([4, 6]);
  ink.beginPath();
  ink.moveTo(aimX, 66);
  ink.lineTo(aimX, headY);
  ink.stroke();
  ink.setLineDash([]);

  ink.textAlign = "center";
  ink.font = "700 22px Georgia, serif";
  for (const floater of state.floaters) {
    ink.globalAlpha = Math.max(0, floater.life);
    ink.fillStyle = "#1c140c";
    ink.fillText(floater.text, floater.x, floater.y);
    ink.globalAlpha = 1;
  }
}

function drawMelon(ink: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ink.fillStyle = "#e7a04a";
  ink.beginPath();
  ink.arc(x, y, radius, 0, Math.PI * 2);
  ink.fill();
  ink.strokeStyle = "#f6e2b0";
  ink.lineWidth = 1.2;
  ink.beginPath();
  ink.arc(x, y, radius * 0.62, 0.4, 2.4);
  ink.stroke();
  ink.beginPath();
  ink.arc(x - 3, y + 2, radius * 0.45, 2.2, 4.4);
  ink.stroke();
}

function drawWalker(ink: CanvasRenderingContext2D, walker: Walker, headY: number) {
  const step = Math.sin(walker.phase) * 7;
  const dizzy = walker.bonk > 0;
  ink.strokeStyle = "#3c2e22";
  ink.lineWidth = 4;
  ink.lineCap = "round";
  ink.beginPath();
  ink.moveTo(walker.x, headY + 16);
  ink.lineTo(walker.x - 8, headY + 42 + step);
  ink.moveTo(walker.x, headY + 16);
  ink.lineTo(walker.x + 8, headY + 42 - step);
  ink.stroke();
  ink.fillStyle = walker.color;
  ink.fillRect(walker.x - 10, headY + 4, 20, 22);
  ink.fillStyle = "#f0c7a2";
  ink.beginPath();
  ink.arc(walker.x, headY, 12, 0, Math.PI * 2);
  ink.fill();
  ink.fillStyle = "#1c140c";
  if (dizzy) {
    ink.font = "12px Georgia, serif";
    ink.textAlign = "center";
    ink.fillText("x", walker.x - 4, headY + 3);
    ink.fillText("x", walker.x + 5, headY + 3);
  } else {
    ink.beginPath();
    ink.arc(walker.x - 4, headY - 1, 1.4, 0, Math.PI * 2);
    ink.arc(walker.x + 4, headY - 1, 1.4, 0, Math.PI * 2);
    ink.fill();
  }
  const hatLift = dizzy ? 18 * (1 - walker.hat / 0.9) : 0;
  ink.fillStyle = "#3c2e22";
  ink.fillRect(walker.x - 14, headY - 16 - hatLift, 28, 5);
  ink.fillRect(walker.x - 8, headY - 24 - hatLift, 16, 8);
}
