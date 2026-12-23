export type Kind = "melon" | "chunk" | "hat" | "head";

export type Body = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  spin: number;
  mass: number;
  inv: number;
  invSpin: number;
  bounce: number;
  grip: number;
  kind: Kind;
  scored: boolean;
  hit: boolean;
  life: number;
  color: string;
};

export type Bounds = { left: number; right: number; ground: number };

export function makeBody(input: {
  x: number;
  y: number;
  r: number;
  kind: Kind;
  mass?: number;
  vx?: number;
  vy?: number;
  spin?: number;
  bounce?: number;
  grip?: number;
  color?: string;
}): Body {
  const mass = input.mass ?? 1;
  const inv = mass > 0 ? 1 / mass : 0;
  const inertia = 0.5 * mass * input.r * input.r;
  return {
    x: input.x,
    y: input.y,
    vx: input.vx ?? 0,
    vy: input.vy ?? 0,
    r: input.r,
    angle: 0,
    spin: input.spin ?? 0,
    mass,
    inv,
    invSpin: inertia > 0 ? 1 / inertia : 0,
    bounce: input.bounce ?? 0.45,
    grip: input.grip ?? 0.45,
    kind: input.kind,
    scored: false,
    hit: false,
    life: input.kind === "hat" ? 2.4 : 99,
    color: input.color ?? "#e7a04a",
  };
}

export function stepBodies(bodies: Body[], dt: number, bounds: Bounds) {
  const slices = 6;
  const step = dt / slices;
  for (let slice = 0; slice < slices; slice += 1) integrate(bodies, step, bounds);
}

function integrate(bodies: Body[], dt: number, bounds: Bounds) {
  for (const body of bodies) {
    if (body.kind === "head") {
      body.vy = 0;
      body.x += body.vx * dt;
      continue;
    }
    body.vy += 1900 * dt;
    body.vx *= 1 - 0.12 * dt;
    body.spin *= 1 - 0.08 * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.spin * dt;
  }

  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) collide(bodies[i], bodies[j]);
  }

  for (const body of bodies) {
    if (body.kind === "head") continue;
    if (body.y + body.r > bounds.ground) {
      body.y = bounds.ground - body.r;
      if (body.vy > 0) bounceSurface(body, 0, -1);
    }
    if (body.x - body.r < bounds.left) {
      body.x = bounds.left + body.r;
      if (body.vx < 0) bounceSurface(body, 1, 0);
    }
    if (body.x + body.r > bounds.right) {
      body.x = bounds.right - body.r;
      if (body.vx > 0) bounceSurface(body, -1, 0);
    }
  }
}

function collide(a: Body, b: Body) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const reach = a.r + b.r;
  if (dist >= reach || dist < 0.0001) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = reach - dist;
  const share = a.inv + b.inv;
  if (share === 0) return;
  const push = overlap / share;
  a.x -= nx * push * a.inv;
  a.y -= ny * push * a.inv;
  b.x += nx * push * b.inv;
  b.y += ny * push * b.inv;

  const contact = relativeContact(a, b, nx, ny);
  const closing = contact.x * nx + contact.y * ny;
  if (closing >= 0) return;

  const bounce = Math.min(a.bounce, b.bounce);
  const normalImpulse = (-(1 + bounce) * closing) / share;
  a.vx -= normalImpulse * nx * a.inv;
  a.vy -= normalImpulse * ny * a.inv;
  b.vx += normalImpulse * nx * b.inv;
  b.vy += normalImpulse * ny * b.inv;

  const tx = -ny;
  const ty = nx;
  const slipped = relativeContact(a, b, nx, ny);
  const slip = slipped.x * tx + slipped.y * ty;
  const spinMass = share + a.r * a.r * a.invSpin + b.r * b.r * b.invSpin;
  const grip = Math.min(a.grip, b.grip);
  const tangent = Math.max(-grip * normalImpulse, Math.min(grip * normalImpulse, -slip / spinMass));
  applyTangent(a, nx * a.r, ny * a.r, tx, ty, -tangent);
  applyTangent(b, -nx * b.r, -ny * b.r, tx, ty, tangent);

  const melon = a.kind === "melon" ? a : b.kind === "melon" ? b : null;
  const head = a.kind === "head" ? a : b.kind === "head" ? b : null;
  if (melon && head && !melon.scored && closing < -120) {
    melon.scored = true;
    head.hit = true;
  }
}

function relativeContact(a: Body, b: Body, nx: number, ny: number) {
  const aPoint = spinVelocity(a.spin, nx * a.r, ny * a.r);
  const bPoint = spinVelocity(b.spin, -nx * b.r, -ny * b.r);
  return { x: b.vx + bPoint.x - a.vx - aPoint.x, y: b.vy + bPoint.y - a.vy - aPoint.y };
}

function spinVelocity(spin: number, rx: number, ry: number) {
  return { x: -spin * ry, y: spin * rx };
}

function applyTangent(body: Body, armX: number, armY: number, tx: number, ty: number, tangent: number) {
  body.vx += tangent * tx * body.inv;
  body.vy += tangent * ty * body.inv;
  body.spin += (armX * tangent * ty - armY * tangent * tx) * body.invSpin;
}

function bounceSurface(body: Body, nx: number, ny: number) {
  if (body.inv === 0) return;
  const into = body.vx * nx + body.vy * ny;
  if (into >= 0) return;
  const normalImpulse = -(1 + body.bounce) * into / body.inv;
  body.vx += normalImpulse * nx * body.inv;
  body.vy += normalImpulse * ny * body.inv;
  const tx = -ny;
  const ty = nx;
  const armX = -nx * body.r;
  const armY = -ny * body.r;
  const spun = spinVelocity(body.spin, armX, armY);
  const slip = (body.vx + spun.x) * tx + (body.vy + spun.y) * ty;
  const denom = body.inv + body.r * body.r * body.invSpin;
  const max = body.grip * Math.abs(normalImpulse);
  const tangent = Math.max(-max, Math.min(max, -slip / denom));
  body.vx += tangent * tx * body.inv;
  body.vy += tangent * ty * body.inv;
  body.spin += (armX * tangent * ty - armY * tangent * tx) * body.invSpin;
  if (ny !== 0 && Math.abs(body.vy) < 22) body.vy = 0;
}
