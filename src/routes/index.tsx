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
type Prize = "gold" | "bird" | "clock";
type Bonus = { kind: Prize; x: number; y: number; vx: number; life: number; r: number };

const SHIRTS = ["#e07a7a", "#7eb6e0", "#9ddeb5", "#f3d7a1", "#c9a4e0"];
const FLESH = ["#e7a04a", "#f0a35a", "#f6c56b", "#d9842b"];
const LEVEL_EVERY = 6;

function rulesFor(level: number, slow: number) {
  const step = Math.max(0, level - 1);
  return {
    speed: 120 + step * 22,
    spawnEvery: Math.max(0.45, 1.05 - step * 0.08),
    maxClimbers: Math.min(7, 4 + Math.floor(step / 2)),
    drag: slow > 0 ? 0.28 : 1,
    bonusEvery: Math.max(2.2, 4.4 - step * 0.25),
  };
}

function Home() {
  const surfaceRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [inside, setInside] = useState(0);
  const [level, setLevel] = useState(1);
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
      bonuses: [] as Bonus[],
      aim: 0.5,
      cool: 0,
      score: 0,
      inside: 0,
      level: 1,
      slow: 0,
      over: false,
      spawn: 0.4,
      bonusIn: 2.2,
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
        speed: 0.9 + Math.random() * 0.28,
      });
    }

    function spawnBonus() {
      const { roof, baseTop } = layout();
      const roll = Math.random();
      const y = roof + 90 + Math.random() * Math.max(80, (baseTop - roof) * 0.5);
      if (roll < 0.42) {
        world.bonuses.push({ kind: "gold", x: 48 + Math.random() * (world.w - 96), y, vx: 0, life: 7, r: 16 });
      } else if (roll < 0.74) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        world.bonuses.push({
          kind: "bird",
          x: dir > 0 ? -24 : world.w + 24,
          y: roof + 80 + Math.random() * 180,
          vx: dir * (170 + Math.random() * 70),
          life: 8,
          r: 18,
        });
      } else {
        world.bonuses.push({ kind: "clock", x: 48 + Math.random() * (world.w - 96), y, vx: 0, life: 6.5, r: 16 });
      }
    }

    function award(points: number, x: number, y: number, label: string) {
      const before = 1 + Math.floor(world.score / LEVEL_EVERY);
      world.score += points;
      const after = 1 + Math.floor(world.score / LEVEL_EVERY);
      world.level = after;
      setScore(world.score);
      setLevel(after);
      const stored = Number(localStorage.getItem("cantaloupe-bonk") || 0);
      const nextBest = Math.max(world.score, Number.isFinite(stored) ? stored : 0);
      localStorage.setItem("cantaloupe-bonk", String(nextBest));
      setBest(nextBest);
      world.floaters.push({ x, y, life: 0.85, text: label });
      if (after > before) world.floaters.push({ x, y: y - 26, life: 1, text: `Level ${after}` });
    }

    function reset() {
      world.bodies = [];
      world.climbers = [];
      world.floaters = [];
      world.bursts = [];
      world.bonuses = [];
      world.score = 0;
      world.inside = 0;
      world.level = 1;
      world.slow = 0;
      world.over = false;
      world.spawn = 0.4;
      world.bonusIn = 2.2;
      world.cool = 0;
      setScore(0);
      setInside(0);
      setLevel(1);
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
      const rules = rulesFor(world.level, world.slow);
      world.cool = Math.max(0, world.cool - dt);
      world.slow = Math.max(0, world.slow - dt);

      if (!world.over) {
        world.spawn -= dt;
        world.bonusIn -= dt;
        const climbing = world.climbers.filter((climber) => climber.state === "climb").length;
        if (world.spawn <= 0 && climbing < rules.maxClimbers) {
          spawnClimber();
          world.spawn = rules.spawnEvery;
        }
        if (world.bonusIn <= 0 && world.bonuses.length < 2) {
          spawnBonus();
          world.bonusIn = rules.bonusEvery;
        }
      }

      for (const bonus of world.bonuses) {
        bonus.x += bonus.vx * dt;
        bonus.life -= dt;
      }
      world.bonuses = world.bonuses.filter((bonus) => bonus.life > 0 && bonus.x > -40 && bonus.x < world.w + 40);

      for (const climber of world.climbers) {
        climber.phase += dt * 7;
        if (climber.state === "climb") {
          if (!world.over) {
            climber.y -= rules.speed * climber.speed * rules.drag * dt;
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
        const bonus = world.bonuses.find((prize) => {
          const dx = melon.x - prize.x;
          const dy = melon.y - prize.y;
          return dx * dx + dy * dy < (melon.r + prize.r) * (melon.r + prize.r);
        });
        const climber = world.climbers.find((person) => {
          if (person.state !== "climb") return false;
          const dx = melon.x - person.x;
          const dy = melon.y - person.y;
          return dx * dx + dy * dy < (melon.r + 20) * (melon.r + 20);
        });
        if (!bonus && !climber) continue;
        const bonusNear = bonus ? (melon.x - bonus.x) ** 2 + (melon.y - bonus.y) ** 2 : Infinity;
        const climberNear = climber ? (melon.x - climber.x) ** 2 + (melon.y - climber.y) ** 2 : Infinity;
        world.bodies.splice(index, 1);
        explode(melon);
        if (bonus && bonusNear <= climberNear) {
          world.bonuses = world.bonuses.filter((prize) => prize !== bonus);
          if (bonus.kind === "gold") award(5, bonus.x, bonus.y - 18, "+5");
          else if (bonus.kind === "bird") award(3, bonus.x, bonus.y - 18, "+3");
          else {
            world.slow = 3.4;
            award(1, bonus.x, bonus.y - 18, "Slow");
          }
          continue;
        }
        if (!climber) continue;
        climber.state = "fall";
        const away = climber.x < world.w / 2 ? -1 : 1;
        climber.vx = away * (260 + Math.random() * 90);
        climber.vy = -180 - Math.random() * 70;
        climber.spin = away * (3 + Math.random() * 3);
        award(1, climber.x, climber.y - 28, "+1");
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
          <p className="mt-1 max-w-xs text-sm">Knock them off. Hit gold +5, a bird +3, or a clock to slow them.</p>
        </div>
        <div className="pointer-events-none absolute top-3 right-4 z-10 text-right">
          <p className="font-display text-4xl tabular-nums">{score}</p>
          <p className="text-xs tracking-[0.14em] uppercase">Level {level}</p>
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
    bonuses: Bonus[];
    slow: number;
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
  for (const bonus of world.bonuses) drawBonus(ink, bonus);
  if (world.slow > 0) {
    ink.fillStyle = "#1c140c";
    ink.font = "700 16px Georgia, serif";
    ink.textAlign = "center";
    ink.fillText("SLOW", w / 2, roof + 14);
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

function drawBonus(ink: CanvasRenderingContext2D, bonus: Bonus) {
  ink.save();
  ink.translate(bonus.x, bonus.y);
  if (bonus.kind === "gold") {
    ink.fillStyle = "#f6d35b";
    ink.beginPath();
    ink.arc(0, 0, bonus.r, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = "#fff4c2";
    ink.lineWidth = 1.4;
    ink.beginPath();
    ink.moveTo(-bonus.r, 0);
    ink.lineTo(bonus.r, 0);
    ink.moveTo(0, -bonus.r);
    ink.lineTo(0, bonus.r);
    ink.stroke();
  } else if (bonus.kind === "bird") {
    if (bonus.vx < 0) ink.scale(-1, 1);
    ink.fillStyle = "#4aa3d8";
    ink.beginPath();
    ink.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2);
    ink.fill();
    ink.beginPath();
    ink.moveTo(4, 0);
    ink.lineTo(16, -7);
    ink.lineTo(16, 4);
    ink.fill();
    ink.fillStyle = "#f7f1e7";
    ink.beginPath();
    ink.ellipse(-2, -6, 8, 3, -0.4, 0, Math.PI * 2);
    ink.fill();
  } else {
    ink.fillStyle = "#f7f1e7";
    ink.beginPath();
    ink.arc(0, 0, bonus.r, 0, Math.PI * 2);
    ink.fill();
    ink.strokeStyle = "#3c2e22";
    ink.lineWidth = 2;
    ink.stroke();
    ink.beginPath();
    ink.moveTo(0, 0);
    ink.lineTo(0, -7);
    ink.moveTo(0, 0);
    ink.lineTo(5, 2);
    ink.stroke();
  }
  ink.restore();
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
