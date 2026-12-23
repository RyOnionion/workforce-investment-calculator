import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { makeBody, stepBodies, type Body } from "@/lib/melon-physics";

export const Route = createFileRoute("/")({ component: Home });

type Climber = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  color: string;
  phase: number;
  state: "climb" | "fall";
  speed: number;
};

type Floater = { x: number; y: number; life: number; text: string };
type Burst = { x: number; y: number; life: number };

const SHIRTS = ["#e07a7a", "#7eb6e0", "#9ddeb5", "#f3d7a1", "#c9a4e0"];
const FLESH = ["#e7a04a", "#f0a35a", "#f6c56b", "#d9842b"];

function Home() {
  const surfaceRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [inside, setInside] = useState(0);
  const [over, setOver] = useState(false);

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

    const world = {
      bodies: [] as Body[],
      climbers: [] as Climber[],
      floaters: [] as Floater[],
      bursts: [] as Burst[],
      aim: 0.5,
      cool: 0,
      score: 0,
      inside: 0,
      over: false,
      spawn: 0.4,
      w: 800,
      h: 640,
    };

    function layout() {
      const ground = world.h - 46;
      return { ground, roof: 64, baseTop: ground - 108, windowBottom: ground - 168 };
    }

    function lanes() {
      const inset = 36;
      return [0, 1, 2, 3, 4].map((index) => inset + ((world.w - inset * 2) * index) / 4);
    }

    function spawnClimber() {
      const taken = world.climbers.filter((climber) => climber.state === "climb");
      const open = lanes().filter((lane) => taken.every((climber) => Math.abs(climber.x - lane) > 36));
      const spot = (open.length > 0 ? open : lanes())[Math.floor(Math.random() * (open.length > 0 ? open.length : lanes().length))];
      const { baseTop } = layout();
      world.climbers.push({
        x: spot,
        y: baseTop + 8,
        vx: 0,
        vy: 0,
        angle: 0,
        spin: 0,
        color: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
        phase: Math.random() * 6,
        state: "climb",
        speed: 46 + Math.random() * 18,
      });
    }

    function reset() {
      world.bodies = [];
      world.climbers = [];
      world.floaters = [];
      world.bursts = [];
      world.score = 0;
      world.inside = 0;
      world.over = false;
      world.spawn = 0.6;
      world.cool = 0;
      setScore(0);
      setInside(0);
      setOver(false);
      spawnClimber();
      spawnClimber();
      spawnClimber();
    }

    function explode(melon: Body) {
      world.bursts.push({ x: melon.x, y: melon.y, life: 0.35 });
      for (let piece = 0; piece < 8; piece += 1) {
        const angle = (Math.PI * 2 * piece) / 8 + Math.random() * 0.4;
        const speed = 160 + Math.random() * 150;
        const pieceBody = makeBody({
          x: melon.x,
          y: melon.y,
          r: 5 + Math.random() * 4,
          kind: "chunk",
          mass: 0.18,
          vx: Math.cos(angle) * speed + melon.vx * 0.2,
          vy: Math.sin(angle) * speed + melon.vy * 0.15,
          spin: (Math.random() - 0.5) * 12,
          bounce: 0.35,
          grip: 0.2,
          color: FLESH[piece % FLESH.length],
        });
        pieceBody.life = 1.15;
        world.bodies.push(pieceBody);
      }
    }

    function dropAt(clientX: number) {
      if (world.over) {
        reset();
        return;
      }
      const rect = surface.getBoundingClientRect();
      const x = Math.min(world.w - 24, Math.max(24, clientX - rect.left));
      world.aim = (x - 24) / Math.max(1, world.w - 48);
      if (world.cool > 0) return;
      world.cool = 0.32;
      world.bodies.push(makeBody({
        x,
        y: 48,
        r: 16,
        kind: "melon",
        mass: 1,
        vx: (Math.random() - 0.5) * 24,
        vy: 30,
        spin: (Math.random() - 0.5) * 2,
        bounce: 0.46,
        grip: 0.4,
      }));
    }

    function resize() {
      const parent = surface.parentElement;
      const w = parent?.clientWidth ?? window.innerWidth;
      const h = Math.max(520, Math.min(window.innerHeight, 900));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.floor(w * dpr);
      surface.height = Math.floor(h * dpr);
      surface.style.width = `${w}px`;
      surface.style.height = `${h}px`;
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      world.w = w;
      world.h = h;
    }

    const onPointerDown = (event: PointerEvent) => dropAt(event.clientX);
    const onPointerMove = (event: PointerEvent) => {
      if (world.over) return;
      const rect = surface.getBoundingClientRect();
      const x = Math.min(world.w - 24, Math.max(24, event.clientX - rect.left));
      world.aim = (x - 24) / Math.max(1, world.w - 48);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") world.aim = Math.max(0, world.aim - 0.05);
      if (event.key === "ArrowRight") world.aim = Math.min(1, world.aim + 0.05);
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        dropAt(surface.getBoundingClientRect().left + 24 + world.aim * (world.w - 48));
      }
    };

    resize();
    reset();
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
      const { ground, roof } = layout();
      world.cool = Math.max(0, world.cool - dt);
      const hurry = 1 + Math.min(1.3, world.score / 12);

      if (!world.over) {
        world.spawn -= dt;
        const climbing = world.climbers.filter((climber) => climber.state === "climb").length;
        if (world.spawn <= 0 && climbing < 5) {
          spawnClimber();
          world.spawn = Math.max(0.85, 2.1 - world.score * 0.06);
        }
      }

      for (const climber of world.climbers) {
        climber.phase += dt * 7;
        if (climber.state === "climb") {
          if (!world.over) {
            climber.y -= climber.speed * hurry * dt;
            if (climber.y < roof + 18) {
              climber.y = world.h + 200;
              world.inside += 1;
              setInside(world.inside);
              if (world.inside >= 3) {
                world.over = true;
                setOver(true);
              }
            }
          }
        } else {
          climber.vy += 1700 * dt;
          climber.x += climber.vx * dt;
          climber.y += climber.vy * dt;
          climber.angle += climber.spin * dt;
        }
      }
      world.climbers = world.climbers.filter((climber) => climber.y < world.h + 80);

      stepBodies(world.bodies, dt, { left: 8, right: world.w - 8, ground });

      for (let index = world.bodies.length - 1; index >= 0; index -= 1) {
        const melon = world.bodies[index];
        if (melon.kind !== "melon" || melon.vy < 80) continue;
        const climber = world.climbers.find((person) => {
          if (person.state !== "climb") return false;
          const dx = melon.x - person.x;
          const dy = melon.y - person.y;
          return dx * dx + dy * dy < (melon.r + 20) * (melon.r + 20);
        });
        if (!climber) continue;
        world.bodies.splice(index, 1);
        explode(melon);
        climber.state = "fall";
        const away = climber.x < world.w / 2 ? -1 : 1;
        climber.vx = away * (260 + Math.random() * 90);
        climber.vy = -180 - Math.random() * 70;
        climber.spin = away * (3 + Math.random() * 3);
        world.score += 1;
        setScore(world.score);
        const stored = Number(localStorage.getItem("cantaloupe-bonk") || 0);
        const nextBest = Math.max(world.score, Number.isFinite(stored) ? stored : 0);
        localStorage.setItem("cantaloupe-bonk", String(nextBest));
        setBest(nextBest);
        world.floaters.push({ x: climber.x, y: climber.y - 28, life: 0.8, text: "+1" });
      }

      for (let index = world.bodies.length - 1; index >= 0; index -= 1) {
        const body = world.bodies[index];
        if (body.kind !== "chunk") continue;
        body.life -= dt;
        if (body.life <= 0) world.bodies.splice(index, 1);
      }
      const melons = world.bodies.filter((body) => body.kind === "melon");
      if (melons.length > 16) {
        const oldest = melons.find((body) => Math.hypot(body.vx, body.vy) < 30);
        if (oldest) world.bodies.splice(world.bodies.indexOf(oldest), 1);
      }

      for (const floater of world.floaters) {
        floater.life -= dt;
        floater.y -= 30 * dt;
      }
      world.floaters = world.floaters.filter((floater) => floater.life > 0);
      for (const burst of world.bursts) burst.life -= dt;
      world.bursts = world.bursts.filter((burst) => burst.life > 0);

      draw(ink, world, layout());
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
    <main className="min-h-screen bg-[#9fd4ef] text-[#1c140c]">
      <div className="relative">
        <div className="pointer-events-none absolute top-3 left-4 z-10">
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Cantaloupe drop</h1>
          <p className="mt-1 max-w-xs text-sm">Knock the climbers off before they reach the roof.</p>
        </div>
        <div className="pointer-events-none absolute top-3 right-4 z-10 text-right">
          <p className="font-display text-4xl tabular-nums">{score}</p>
          <p className="text-xs tracking-[0.14em] uppercase">Best {best}</p>
          <p className="text-xs tracking-[0.14em] uppercase">Got in {inside}/3</p>
        </div>
        {over ? (
          <p className="pointer-events-none absolute bottom-8 left-0 z-10 w-full text-center text-sm">Three got in. Tap to try again.</p>
        ) : null}
        <canvas ref={surfaceRef} className="block h-[100svh] w-full touch-none" aria-label="Drop cantaloupes on people climbing the building" />
      </div>
    </main>
  );
}

function draw(
  ink: CanvasRenderingContext2D,
  world: {
    w: number;
    h: number;
    aim: number;
    over: boolean;
    bodies: Body[];
    climbers: Climber[];
    floaters: Floater[];
    bursts: Burst[];
  },
  box: { ground: number; roof: number; baseTop: number; windowBottom: number },
) {
  const { w, h } = world;
  const { ground, roof, baseTop, windowBottom } = box;
  const sky = ink.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8ecae6");
  sky.addColorStop(1, "#d7efe8");
  ink.fillStyle = sky;
  ink.fillRect(0, 0, w, h);

  ink.fillStyle = "#e7e1d6";
  ink.fillRect(0, roof + 16, w, ground - roof - 16);
  ink.fillStyle = "#4a3f36";
  ink.fillRect(0, roof, w, 18);
  ink.fillStyle = "#6b5c4e";
  ink.fillRect(0, roof + 18, w, 8);

  const columns = w < 520 ? 3 : 4;
  const windowW = 34;
  const windowH = 44;
  const margin = Math.max(48, w * 0.1);
  const columnGap = (w - margin * 2) / columns;
  const rows = Math.max(2, Math.min(5, Math.floor((windowBottom - (roof + 40)) / 62)));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const x = margin + columnGap * col + columnGap / 2 - windowW / 2;
      const y = roof + 40 + row * 62;
      if (y + windowH > windowBottom) continue;
      ink.fillStyle = "#f7f1e7";
      ink.fillRect(x - 4, y - 4, windowW + 8, windowH + 8);
      ink.fillStyle = "#243044";
      ink.fillRect(x, y, windowW, windowH);
      ink.strokeStyle = "#9fd4ef";
      ink.lineWidth = 1;
      ink.beginPath();
      ink.moveTo(x + windowW / 2, y);
      ink.lineTo(x + windowW / 2, y + windowH);
      ink.moveTo(x, y + windowH / 2);
      ink.lineTo(x + windowW, y + windowH / 2);
      ink.stroke();
    }
  }

  ink.fillStyle = "#cfc6b8";
  ink.fillRect(0, baseTop, w, ground - baseTop);
  ink.fillStyle = "#b7ad9e";
  ink.fillRect(0, baseTop, w, 10);
  const doorW = 46;
  const doorH = 74;
  const doorX = w / 2 - doorW / 2;
  const doorY = ground - doorH;
  ink.fillStyle = "#f7f1e7";
  ink.fillRect(doorX - 6, doorY - 6, doorW + 12, doorH + 6);
  ink.fillStyle = "#3c2e22";
  ink.fillRect(doorX, doorY, doorW, doorH);
  ink.fillStyle = "#e7a04a";
  ink.beginPath();
  ink.arc(doorX + doorW - 10, doorY + doorH / 2, 2.2, 0, Math.PI * 2);
  ink.fill();

  ink.fillStyle = "#d5cfc3";
  ink.fillRect(doorX - 18, ground - 8, doorW + 36, 8);
  ink.fillRect(doorX - 28, ground - 4, doorW + 56, 8);
  ink.fillStyle = "#c9c3b6";
  ink.fillRect(0, ground, w, 8);
  ink.fillStyle = "#b7b1a4";
  ink.fillRect(0, ground + 8, w, h - ground - 8);

  for (const burst of world.bursts) {
    ink.globalAlpha = Math.max(0, burst.life / 0.35);
    ink.strokeStyle = "#f0a35a";
    ink.lineWidth = 3;
    ink.beginPath();
    ink.arc(burst.x, burst.y, 18 + (1 - burst.life / 0.35) * 36, 0, Math.PI * 2);
    ink.stroke();
    ink.globalAlpha = 1;
  }

  for (const body of world.bodies) {
    if (body.kind === "melon") drawMelon(ink, body);
    if (body.kind === "chunk") drawChunk(ink, body);
  }
  for (const climber of world.climbers) {
    if (climber.y > -40) drawClimber(ink, climber);
  }

  if (!world.over) {
    const aimX = 24 + world.aim * (w - 48);
    ink.globalAlpha = 0.45;
    drawMelon(ink, { x: aimX, y: 34, r: 16, angle: 0 } as Body);
    ink.globalAlpha = 1;
  }

  ink.textAlign = "center";
  ink.font = "700 22px Georgia, serif";
  for (const floater of world.floaters) {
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

function drawChunk(ink: CanvasRenderingContext2D, body: Body) {
  ink.save();
  ink.translate(body.x, body.y);
  ink.rotate(body.angle);
  ink.fillStyle = body.color;
  ink.beginPath();
  ink.moveTo(0, 0);
  ink.arc(0, 0, body.r, -0.5, 1);
  ink.closePath();
  ink.fill();
  ink.restore();
}

function drawClimber(ink: CanvasRenderingContext2D, climber: Climber) {
  const reach = Math.sin(climber.phase) * 5;
  ink.save();
  ink.translate(climber.x, climber.y);
  if (climber.state === "fall") ink.rotate(climber.angle);
  ink.strokeStyle = "#3c2e22";
  ink.lineWidth = 3;
  ink.lineCap = "round";
  ink.beginPath();
  ink.moveTo(-4, 8);
  ink.lineTo(-8, 22 + reach);
  ink.moveTo(4, 8);
  ink.lineTo(8, 22 - reach);
  ink.moveTo(-6, -2);
  ink.lineTo(-12, climber.state === "climb" ? -16 - reach : 6);
  ink.moveTo(6, -2);
  ink.lineTo(12, climber.state === "climb" ? -10 + reach : 8);
  ink.stroke();
  ink.fillStyle = climber.color;
  ink.fillRect(-8, -6, 16, 18);
  ink.fillStyle = "#f0c7a2";
  ink.beginPath();
  ink.arc(0, -14, 8, 0, Math.PI * 2);
  ink.fill();
  ink.fillStyle = "#1c140c";
  if (climber.state === "fall") {
    ink.font = "10px Georgia, serif";
    ink.textAlign = "center";
    ink.fillText("x", -3, -12);
    ink.fillText("x", 3, -12);
  } else {
    ink.beginPath();
    ink.arc(-3, -15, 1.1, 0, Math.PI * 2);
    ink.arc(3, -15, 1.1, 0, Math.PI * 2);
    ink.fill();
  }
  ink.restore();
}
