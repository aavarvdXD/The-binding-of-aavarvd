// These rules run only on Floor II. Boss slams reuse the same warning clock.
import { difficulty } from "./difficulty.js";
import { D } from "./util.js";
import { has, damageEnemy } from "./bindings.js";
import { hurt } from "./player.js";
import { sfx } from "./audio.js";
import { blk } from "./rooms.js";

export const FIELD = { left: 88, right: 152, top: 24, bottom: 152 };
export const BURST_TIME = 0.46;
const WARNING = 1.1, INTERVAL = 3.7;

// Positions are committed at warning time. Only natural faults damage enemies.
export function markFault(s, x, y, source = null, offset = 0) {
  const radius = source?.t === "trueMimic" ? 25 : 14;
  s.faults.push({ x, y, age: 0, delay: (source ? (1 - source.phase * 0.10) * difficulty(s).interval : WARNING) + offset,
    radius, hostile: !!source, marked: source?.mk > 0 });
}

// The current changes velocity, allowing shots fired across it to curve.
function current(s, dt) {
  const inside = (b) => b.x >= FIELD.left && b.x <= FIELD.right &&
    b.y >= FIELD.top && b.y <= FIELD.bottom;
  for (const b of [...s.sh_, ...s.eb]) {
    if (!inside(b) || b.ec) continue;
    b.vy = Math.max(-240, Math.min(240, b.vy + s.r.direction * dt * 185));
    if (b.h && has("lens", b.weapon || "shuriken")) b.l += dt * 0.7;
  }
  for (const e of s.es) {
    const y = e.y + s.r.direction * dt * 22;
    if (inside(e) && !blk(e.x, y, 0) && !e.major && !(e.root > 0)) e.y = y;
  }
}

export function updateDistortions(s, dt) {
  const r = s.r;
  if (r.distortion === "current" && !r.clr) current(s, dt);
  if (r.distortion === "fault" && !r.clr && (s.faultTimer -= dt) <= 0) {
    s.faultTimer = INTERVAL;
    const horizontal = Math.random() < 0.5;
    for (const n of [-2, -1, 0, 1, 2]) {
      const x = s.x + (horizontal ? n * 32 : 0), y = s.y + (horizontal ? 0 : n * 32);
      if (!blk(x, y, 0)) markFault(s, x, y, null, Math.abs(n) * 0.11);
    }
    sfx(260, 0.16, "square", 0.035, 250);
  }
  const struck = new Set();
  let sounded = false;
  s.faults = s.faults.filter((f) => {
    const warning = f.age < f.delay;
    f.age += dt;
    if (warning && f.age >= f.delay) {
      if (!sounded) sfx(105, 0.14, "triangle", 0.045, -48);
      sounded = true;
      s.shake = Math.max(3, s.shake);
      if (D(f.x, f.y, s.x, s.y) <= f.radius) hurt(f.hostile ? 2 : 1, f.marked);
      if (!f.hostile) for (const e of s.es) {
        if (e.sp > 0 || struck.has(e) || D(f.x, f.y, e.x, e.y) > f.radius + e.r) continue;
        struck.add(e);
        damageEnemy(e, 4);
      }
    }
    return f.age < f.delay + BURST_TIME;
  });
}
