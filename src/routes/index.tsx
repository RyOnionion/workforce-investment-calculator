import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { makeBody, stepBodies, type Body } from "@/lib/melon-physics";

export const Route = createFileRoute("/")({ component: Home });

type Walker = { dir: number; speed: number; color: string; phase: number; bonk: number; body: Body };
type Floater = { x: number; y: number; life: number; text: string };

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

    const bodies: Body[] = [];
    const walkers: Walker[] = SHIRTS.map((color, index) => {
      const body = makeBody({ x: 90 + index * 130, y: 400, r: 14, kind: "head", mass: 3.2, bounce: 0.15, grip: 0.9, color });
      bodies.push(body);
      return { dir: index % 2 === 0 ? 1 : -1, speed: 54 + index * 9, color, phase: index * 1.2, bonk: 0, body };
    });
    const floaters: Floater[] = [];
    const state = { aim: 0.5, cool: 0, score: 0, w: 800, h: 640 };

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
      const x = Math.min(state.w - 24, Math.max(24, clientX - rect.left));
      state.aim = (x - 24) / Math.max(1, state.w - 48);
      if (state.cool > 0) return;
      state.cool = 0.28;
      bodies.push(makeBody({
        x,
        y: 70,
        r: 16,
        kind: "melon",
        mass: 1,
        vx: (Math.random() - 0.5) * 30,
        vy: 40,
        spin: (Math.random() - 0.5) * 2,
        bounce: 0.52,
        grip: 0.55,
      }));
    }

    const onPointerDown = (event: PointerEvent) => dropAt(event.clientX);
    const onPointerMove = (event: PointerEvent) => {
      const rect = surface.getBoundingClientRect();
      const x = Math.min(state.w - 24, Math.max(24, event.clientX - rect.left));
      state.aim = (x - 24) / Math.max(1, state.w - 48);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") state.aim = Math.max(0, state.aim - 0.05);
      if (event.key === "ArrowRight") state.aim = Math.min(1, state.aim + 0.05);
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        dropAt(surface.getBoundingClientRect().left + 24 + state.aim * (state.w - 48));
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
      const ground = h - 28;
      const headY = ground - 64;
      state.cool = Math.max(0, state.cool - dt);
      const pace = 1 + Math.min(1.4, state.score / 24);

      for (const walker of walkers) {
        walker.phase += dt * 7;
        walker.bonk = Math.max(0, walker.bonk - dt);
        const wanted = walker.dir * walker.speed * pace;
        walker.body.vx += (wanted - walker.body.vx) * Math.min(1, dt * 2.2);
        walker.body.vy = 0;
        walker.body.y = headY;
        if (walker.body.x < 40) walker.dir = 1;
        if (walker.body.x > w - 40) walker.dir = -1;
      }

      stepBodies(bodies, dt, { left: 12, right: w - 12, ground });

      for (const walker of walkers) {
        walker.body.y = headY;
        walker.body.vy = 0;
        if (!walker.body.hit) continue;
        walker.body.hit = false;
        walker.bonk = 0.8;
        state.score += 1;
        setScore(state.score);
        const stored = Number(localStorage.getItem("cantaloupe-bonk") || 0);
        const nextBest = Math.max(state.score, Number.isFinite(stored) ? stored : 0);
        localStorage.setItem("cantaloupe-bonk", String(nextBest));
        setBest(nextBest);
        floaters.push({ x: walker.body.x, y: headY - 40, life: 0.85, text: "BONK" });
        bodies.push(makeBody({
          x: walker.body.x,
          y: headY - 22,
          r: 9,
          kind: "hat",
          mass: 0.22,
          vx: walker.body.vx + (Math.random() - 0.5) * 160,
          vy: -460 - Math.random() * 80,
          spin: (Math.random() - 0.5) * 14,
          bounce: 0.35,
          grip: 0.3,
          color: "#3c2e22",
        }));
      }

      for (let index = bodies.length - 1; index >= 0; index -= 1) {
        const body = bodies[index];
        if (body.kind === "hat") {
          body.life -= dt;
          if (body.life <= 0) bodies.splice(index, 1);
        }
      }
      const melons = bodies.filter((body) => body.kind === "melon");
      if (melons.length > 28) {
        const settled = melons.filter((body) => Math.hypot(body.vx, body.vy) < 40).sort((a, b) => a.y - b.y);
        const doomed = settled[0];
        if (doomed) bodies.splice(bodies.indexOf(doomed), 1);
      }

      for (const floater of floaters) {
        floater.life -= dt;
        floater.y -= 34 * dt;
      }
      for (let index = floaters.length - 1; index >= 0; index -= 1) {
        if (floaters[index].life <= 0) floaters.splice(index, 1);
      }

      draw(ink, { w, h, aim: state.aim, bodies, walkers, floaters, ground, headY });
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
          <p className="mt-1 text-sm">Tap to drop. They bounce, roll, and bonk hats.</p>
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

function draw(ink: CanvasRenderingContext2D, scene: { w: number; h: number; aim: number; bodies: Body[]; walkers: Walker[]; floaters: Floater[]; ground: number; headY: number }) {
  const { w, h, ground, headY } = scene;
  const sky = ink.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#9fd4ef");
  sky.addColorStop(1, "#d7efe4");
  ink.fillStyle = sky;
  ink.fillRect(0, 0, w, h);
  ink.fillStyle = "#6d5844";
  ink.fillRect(0, 64, w, ground - 64);
  const rows = Math.max(1, Math.ceil((ground - 96) / 46));
  for (let row = 0; row < rows; row += 1) {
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

  for (const body of scene.bodies) {
    if (body.kind === "head") continue;
    ink.fillStyle = "rgba(60,46,34,0.18)";
    ink.beginPath();
    ink.ellipse(body.x, ground - 3, body.r * 0.8, 5, 0, 0, Math.PI * 2);
    ink.fill();
  }
  for (const walker of scene.walkers) drawWalker(ink, walker, headY);
  for (const body of scene.bodies) {
    if (body.kind === "melon") drawMelon(ink, body);
    if (body.kind === "hat") drawHat(ink, body);
  }

  const aimX = 24 + scene.aim * (w - 48);
  ink.globalAlpha = 0.45;
  drawMelon(ink, { x: aimX, y: 40, r: 16, angle: 0 } as Body);
  ink.globalAlpha = 1;
  ink.strokeStyle = "#3c2e22";
  ink.setLineDash([4, 6]);
  ink.beginPath();
  ink.moveTo(aimX, 58);
  ink.lineTo(aimX, headY);
  ink.stroke();
  ink.setLineDash([]);

  ink.textAlign = "center";
  ink.font = "700 22px Georgia, serif";
  for (const floater of scene.floaters) {
    ink.globalAlpha = Math.max(0, floater.life);
    ink.fillStyle = "#1c140c";
    ink.fillText(floater.text, floater.x, floater.y);
    ink.globalAlpha = 1;
  }
}

function drawMelon(ink: CanvasRenderingContext2D, body: Body) {
  ink.save();
  ink.translate(body.x, body.y);
  ink.rotate(body.angle);
  ink.fillStyle = "#e7a04a";
  ink.beginPath();
  ink.arc(0, 0, body.r, 0, Math.PI * 2);
  ink.fill();
  ink.strokeStyle = "#f6e2b0";
  ink.lineWidth = 1.3;
  ink.beginPath();
  ink.moveTo(-body.r, 0);
  ink.lineTo(body.r, 0);
  ink.moveTo(0, -body.r);
  ink.lineTo(0, body.r);
  ink.stroke();
  ink.restore();
}

function drawHat(ink: CanvasRenderingContext2D, body: Body) {
  ink.save();
  ink.translate(body.x, body.y);
  ink.rotate(body.angle);
  ink.fillStyle = "#3c2e22";
  ink.fillRect(-body.r, -3, body.r * 2, 5);
  ink.fillRect(-body.r * 0.45, -body.r, body.r * 0.9, body.r);
  ink.restore();
}

function drawWalker(ink: CanvasRenderingContext2D, walker: Walker, headY: number) {
  const x = walker.body.x;
  const step = Math.sin(walker.phase) * 7;
  const dizzy = walker.bonk > 0;
  const lean = Math.max(-0.4, Math.min(0.4, walker.body.vx / 420));
  ink.save();
  ink.translate(x, headY + 16);
  ink.rotate(lean);
  ink.strokeStyle = "#3c2e22";
  ink.lineWidth = 4;
  ink.lineCap = "round";
  ink.beginPath();
  ink.moveTo(0, 0);
  ink.lineTo(-8, 26 + step);
  ink.moveTo(0, 0);
  ink.lineTo(8, 26 - step);
  ink.stroke();
  ink.fillStyle = walker.color;
  ink.fillRect(-10, -12, 20, 22);
  ink.restore();
  ink.fillStyle = "#f0c7a2";
  ink.beginPath();
  ink.arc(x, headY, 12, 0, Math.PI * 2);
  ink.fill();
  ink.fillStyle = "#1c140c";
  if (dizzy) {
    ink.font = "12px Georgia, serif";
    ink.textAlign = "center";
    ink.fillText("x", x - 4, headY + 3);
    ink.fillText("x", x + 5, headY + 3);
  } else {
    ink.beginPath();
    ink.arc(x - 4, headY - 1, 1.4, 0, Math.PI * 2);
    ink.arc(x + 4, headY - 1, 1.4, 0, Math.PI * 2);
    ink.fill();
  }
  if (walker.bonk > 0.15) return;
  ink.fillStyle = "#3c2e22";
  ink.fillRect(x - 14, headY - 16, 28, 5);
  ink.fillRect(x - 8, headY - 24, 16, 8);
}
