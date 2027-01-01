// Floor II attack plans are data. A save during a tell retains its aim and clock.
import { difficulty } from "./difficulty.js";
import { D, RI } from "./util.js";
import { eshot } from "./projectiles.js";
import { blk } from "./rooms.js";
import { sfx } from "./audio.js";
import { markFault } from "./distortions.js";
import { part } from "./effects.js";
import { tryDodge } from "./bindings.js";

export const HP = { riftling: 7, trueMimic: 180, cartographer: 247.5 };
const PHASES = [
  { warn: 0.72, speed: 232, charges: 1, chain: 0.54, rest: 0.63, stalk: 0.27, shots: 5 },
  { warn: 0.60, speed: 258, charges: 2, chain: 0.48, rest: 0.53, stalk: 0.22, shots: 5 },
  { warn: 0.52, speed: 284, charges: 3, chain: 0.42, rest: 0.46, stalk: 0.18, shots: 7 },
];
const REDRAW = [
  ["4,3", "4,4", "10,6", "10,7", "9,3", "5,7"],
  ["3,6", "4,6", "10,4", "11,4", "6,3", "8,7"],
];
const ROUTE = [[120, 88], [180, 88], [120, 88], [120, 128],
  [120, 88], [60, 88], [120, 88], [120, 64]];
const MOVES = ["lunge", "shot", "decoy", "slam", "shot", "lunge", "slam", "decoy"];
const MAP_MOVES = ["shot", "ring", "slam", "ring", "shot", "slam"];
const TITLES = {
  trueMimic: [["RAVENOUS", "MIMIC"], ["ENDLESS", "HUNGER"]],
  cartographer: [["THE LOST", "ATLAS"], ["THE LAST", "HORIZON"]],
};

// Start a state with an explicit duration, also used to animate the warning.
function plan(e, action, time) {
  e.action = action;
  e.tm = e.duration = time;
}

// Pick only unobstructed destinations, with a minimum gap before the follow-up.
function blink(e, s, dt) {
  if ((e.tm -= dt) > 0) return;
  if (e.action === "blink") {
    part(e.x, e.y, "#ffb347", 5, 35);
    Object.assign(e, e.target);
    part(e.x, e.y, "#ffb347", 5, 35);
    e.aim = Math.atan2(s.y - e.y, s.x - e.x);
    plan(e, "aim", 0.65);
  } else if (e.action === "aim") {
    eshot(e.x, e.y, e.aim, 92, e).energy = true;
    plan(e, "recover", 1.5);
  } else {
    const options = [];
    for (const x of [40, 88, 152, 200]) for (const y of [40, 88, 136])
      if (!blk(x, y, 0) && D(x, y, s.x, s.y) > 54 && D(x, y, e.x, e.y) > 36)
        options.push({ x, y });
    if (!options.length) return plan(e, "recover", 0.4);
    e.target = options[RI(options.length)];
    plan(e, "blink", 0.9);
  }
}

// A stationary target is punished, but changing direction after the tell always works.
function predict(e, s, lead) {
  return {
    x: Math.max(24, Math.min(216, s.x + e.trackX * lead)),
    y: Math.max(24, Math.min(152, s.y + e.trackY * lead)),
  };
}
function lockAim(e, s, lead) {
  const p = predict(e, s, lead);
  e.aim = Math.atan2(p.y - e.y, p.x - e.x);
}

// One solid chest rises among the fading copies before the switch.
function copies(e, s) {
  const places = [[44, 40], [196, 136], [196, 40], [44, 136]];
  s.decoys = places.map(([x, y]) => ({ x, y, l: 3, r: 12 }));
  const far = s.decoys.slice().sort((a, b) => D(b.x, b.y, s.x, s.y) - D(a.x, a.y, s.x, s.y))[0];
  e.target = { x: far.x, y: far.y };
  plan(e, "decoy", 0.85);
}

// A new phase can only start after a committed attack. The health gate prevents skipping it.
function phaseChange(e, s, mimic) {
  e.phase++;
  s.eb = [];
  s.decoys = [];
  s.faults = [];
  s.shake = 6;
  const col = e.phase === 1 ? "#ffd23f" : "#ff5d73";
  s.ban = { lines: TITLES[e.t][e.phase - 1], col, t: 0, l: 1.1 };
  part(e.x, e.y, col, 28, 90);
  if (!mimic) e.layout = REDRAW[e.phase - 1];
  plan(e, mimic ? "enrage" : "redraw", mimic ? 1.65 : 2.6);
  e.inv = e.tm;
  sfx(100, 0.55, "triangle", 0.07, 440);
}

// Never create cover under a character, inside an exit lane, or on an unmarked tile.
function redraw(e, s) {
  s.r.o = new Set(e.layout.filter((tile) => {
    const [x, y] = tile.split(",").map((n) => Number(n) * 16 + 8);
    return D(x, y, s.x, s.y) > 19 && D(x, y, e.x, e.y) > 26;
  }));
  delete s.r.cv;
  for (const tile of s.r.o) {
    const [x, y] = tile.split(",").map(Number);
    part(x * 16 + 8, y * 16 + 8, "#bdb2d6", 4, 42);
  }
  s.shake = 4;
}

function ring(e, count) {
  for (let i = 0; i < count; i++)
    eshot(e.x, e.y, (i + 0.5) * 2 * Math.PI / count, 68 + e.phase * 5, e).energy = true;
}

// The Cartographer patrols the two lanes that never get walled in.
// Cross the centre before changing axes, keeping the wings off the outer walls.
function patrol(e, step) {
  e.waypoint ??= 0;
  const [x, y] = ROUTE[e.waypoint];
  const d = D(e.x, e.y, x, y);
  if (d < 3) {
    e.x = x;
    e.y = y;
    e.waypoint = (e.waypoint + 1) % ROUTE.length;
    return;
  }
  const speed = 58 + e.phase * 9;
  step((x - e.x) * speed / d, (y - e.y) * speed / d);
}

// Four compass points with a pair of slower shots flanking each one.
// Later phases fill the diagonals, then rotate the safe lanes on alternate casts.
function compass(e) {
  // The second pulse is a thinner, offset wheel with space to cut through.
  if (e.follow) {
    for (let i = 0; i < 8; i++)
      eshot(e.x, e.y, (i + 0.5) * Math.PI / 4, 96 + 8 * e.phase, e).energy = true;
    return;
  }
  const offset = e.phase === 2 && e.turn % 6 === 4 ? Math.PI / 4 : 0;
  for (let i = 0; i < 4; i++) {
    const a = offset + i * Math.PI / 2;
    eshot(e.x, e.y, a, 106 + 10 * e.phase, e);
    for (const sign of [-1, 1])
      eshot(e.x, e.y, a + sign * 0.24, 73 + 7 * e.phase, e).energy = true;
    if (e.phase) eshot(e.x, e.y, a + Math.PI / 4, 72, e);
  }
}

// Draw a row, then a cross through the player's last position.
// The Mimic instead predicts the dodge and commits to separated heavy impacts.
function slam(e, s) {
  if (e.t === "cartographer") {
    const horizontal = e.turn % 2 === 0;
    markFault(s, s.x, s.y, e);
    for (const n of [-2, -1, 1, 2]) {
      for (const axis of [horizontal, !horizontal]) {
        if (axis !== horizontal && Math.abs(n) > e.phase) continue;
        const x = s.x + (axis ? n * 32 : 0), y = s.y + (axis ? 0 : n * 32);
        if (!blk(x, y, 0)) markFault(s, x, y, e, Math.abs(n) * 0.12);
      }
    }
  } else {
    const p = predict(e, s, 0);
    markFault(s, p.x, p.y, e);
    const axis = Math.abs(e.trackX) >= Math.abs(e.trackY) ? "x" : "y";
    const sign = Math.sign(axis === "x" ? e.trackX : e.trackY) || 1;
    for (const side of [sign, -sign].slice(0, e.phase)) {
      const q = { ...p };
      q[axis] += 54 * side;
      if (!blk(q.x, q.y, 0)) markFault(s, q.x, q.y, e, 0.16);
    }
  }
  sfx(180, 0.2, "triangle", 0.06, -75);
  plan(e, "slam", 1.05 - e.phase * 0.10);
}

// Only surviving decoys shoot. Their lids open with the real chest, so
// breaking a copy during the wind-up creates a safe lane.
function volley(e, s, p, mimic) {
  const count = e.follow ? 3 : p.shots;
  for (let i = 0; i < count; i++) {
    const n = i - (count - 1) / 2;
    const angle = e.aim + n * (mimic ? 0.25 : 0.19);
    if (mimic) {
      const b = eshot(e.x, e.y, angle, 84 + e.phase * 9, e);
      Object.assign(b, { energy: true, dmg: 1.5, split: e.phase || !n ? 0.68 : 0 });
    } else {
      eshot(e.x, e.y, angle, 107 + e.phase * 11, e);
      if (!e.follow && e.phase && Math.abs(n) < 2)
        eshot(e.x, e.y, angle + 0.095, 67 + e.phase * 5, e).energy = true;
    }
  }
  if (mimic) {
    for (const d of s.decoys) {
      if (D(d.x, d.y, s.x, s.y) > 36)
        eshot(d.x, d.y, Math.atan2(s.y - d.y, s.x - d.x), 76 + e.phase * 7, e);
      d.l = Math.min(d.l, 0.22);
    }
  }
  sfx(90, 0.2, "sawtooth", 0.07, -30);
}

// Motion, warning and recovery are distinct states. Aim never changes mid-lunge.
export function updateEncounter(e, s, dt, { step, d, an }) {
  if (e.t === "riftling") return blink(e, s, dt);
  const mimic = e.t === "trueMimic", p = PHASES[e.phase];
  const weight = Math.min(1, dt * 9);
  for (const [axis, key] of [["x", "trackX"], ["y", "trackY"]]) {
    const v = (s[axis] - (e.last?.[axis] ?? s[axis])) / Math.max(dt, 0.001);
    e[key] = (e[key] || 0) * (1 - weight) + Math.max(-86, Math.min(86, v)) * weight;
  }
  e.last = { x: s.x, y: s.y };
  if (!e.action) plan(e, "awaken", 1);
  if (e.action === "redraw" || e.action === "enrage") e.inv = e.tm + 0.05;
  if (e.phase < 2 && e.hp <= e.mhp * (2 - e.phase) / 3 &&
      ["recover", "stalk", "awaken"].includes(e.action)) return phaseChange(e, s, mimic);
  // Track movement early, then commit before launch. Never turn during a dash.
  if (e.action === "lunge" && e.tm > 0.38 / difficulty(s).interval) lockAim(e, s, 0.18 + 0.07 * e.phase);
  if (e.action === "shot" && e.tm > 0.24 / difficulty(s).interval) lockAim(e, s, 0.12 + 0.06 * e.phase);
  if (e.action === "charge") {
    step(Math.cos(e.aim) * p.speed, Math.sin(e.aim) * p.speed);
    if (!e.grazed && d > e.r + 5 && d < e.r + 14) { tryDodge(); e.grazed = true; }
  }
  if (!mimic && ["stalk", "recover"].includes(e.action)) patrol(e, step);
  if (mimic && e.action === "stalk" && d > 48) {
    const speed = 64 + e.phase * 12;
    step(Math.cos(an) * speed, Math.sin(an) * speed);
  }
  const interval = ["awaken", "redraw", "enrage", "charge"].includes(e.action) ? 1 : difficulty(s).interval;
  if ((e.tm -= dt / interval) > 0) return;
  switch (e.action) {
    case "redraw":
      e.inv = 0;
      redraw(e, s);
      return plan(e, "stalk", p.stalk);
    case "enrage":
      e.inv = 0;
      ring(e, 12);
      return plan(e, "stalk", 0.65);
    case "awaken":
    case "recover":
      return plan(e, "stalk", p.stalk);
    case "stalk": {
      const moves = mimic ? MOVES : MAP_MOVES;
      let action = moves[e.turn++ % moves.length];
      if (d < 42 && e.previous !== "slam") action = "slam";
      e.previous = action;
      e.follow = 0;
      e.charges = mimic ? p.charges : 1;
      lockAim(e, s, e.phase ? 0.28 : 0);
      if (action === "decoy") return copies(e, s);
      if (action === "slam") return slam(e, s);
      if (action === "lunge") sfx(110, 0.3, "triangle", 0.06, 210);
      else sfx(420, 0.15, "triangle", 0.05, 340);
      return plan(e, action, p.warn);
    }
    case "lunge":
      sfx(155, 0.13, "sawtooth", 0.05, -90);
      part(e.x, e.y, "#ffd36b", 5, 35);
      e.grazed = false;
      return plan(e, "charge", 0.55);
    case "charge":
      if (--e.charges > 0) {
        lockAim(e, s, 0.2);
        sfx(110, 0.3, "triangle", 0.06, 210);
        return plan(e, "lunge", p.chain);
      }
      break;
    case "decoy":
      Object.assign(e, e.target);
      s.decoys = s.decoys.filter((c) => c.x !== e.x || c.y !== e.y);
      lockAim(e, s, 0.3);
      return plan(e, "shot", p.warn);
    case "shot":
      volley(e, s, p, mimic);
      // The Cartographer reacquires the player between bursts. Wing lifts
      // announce each follow-up and a completed sequence always leaves a rest.
      if (!mimic && (e.follow || 0) < e.phase) {
        e.follow = (e.follow || 0) + 1;
        lockAim(e, s, 0.17);
        return plan(e, "shot", 0.42);
      }
      break;
    case "ring":
      compass(e);
      sfx(110, 0.18, "sawtooth", 0.06, -40);
      if (e.phase && !e.follow) {
        e.follow = 1;
        return plan(e, "ring", 0.58 - e.phase * 0.06);
      }
      break;
  }
  plan(e, "recover", p.rest);
}
