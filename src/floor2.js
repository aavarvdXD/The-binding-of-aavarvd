// Floor II extends the existing room graph. Discovery remains separate from the guide.
import { S } from "./state.js";
import { RI, D } from "./util.js";
import { mk } from "./enemies.js";
import { enter } from "./rooms.js";
import { grantWeapon, WEAPONS } from "./weapons.js";
import { toast, pickScr } from "./ui.js";
import { heal } from "./player.js";
import { sfx } from "./audio.js";

// Preserve an unresolved rescue. Otherwise use its room for combat.
export function assignFloor2(rooms, keeper) {
  const kid = rooms.find((r) => r.t === "kidnap");
  if (keeper?.resc || keeper?.keeperDead) {
    Object.assign(kid, { t: "fight", clr: false, open: false });
    delete kid.sk;
  }
  const pool = rooms.filter((r) => r.t === "fight");
  for (const t of ["treasure", "treasure", "trueTreasure"]) {
    const r = pool.splice(RI(pool.length), 1)[0];
    Object.assign(r, { t, mimic: false, open: true, chosen: null, active: false });
    r.o.clear();
    if (t === "treasure") {
      const rewards = [WEAPONS[1 + RI(3)], ["coins", "health", "binding"][RI(3)]];
      if (RI(2)) rewards.reverse();
      const bite = RI(4) === 0 ? RI(2) : -1;
      r.chests = rewards.map((reward, i) => ({ x: 80 + i * 80, y: 88, reward, bite: i === bite }));
    }
  }
  // Keep both door axes clear. The banks of a current leave its entire channel open.
  const banks = [
    ["4,3", "4,4", "10,6", "10,7", "3,7", "11,3"],
    ["3,3", "4,3", "10,3", "11,3", "4,7", "10,7"],
    ["3,4", "3,6", "11,4", "11,6"],
  ];
  const ridges = [
    ["4,3", "5,3", "9,7", "10,7", "9,3", "5,7"],
    ["3,3", "11,3", "6,4", "8,6", "3,7", "11,7"],
    ["5,4", "9,4", "5,6", "9,6"],
  ];
  const first = RI(3);
  pool.forEach((r, i) => {
    r.mimic = false;
    r.distortion = i % 2 ? "current" : "fault";
    r.direction = RI(2) ? 1 : -1;
    const layout = (i % 2 ? banks : ridges)[(first + Math.floor(i / 2)) % 3];
    r.o = new Set(layout.map((tile) => {
      const [x, y] = tile.split(",");
      return x + "," + (r.direction > 0 ? y : 10 - y);
    }));
  });
}

// The resting chest is solid. Its footprint disappears when the mimic leaves it.
// Old saves and a chest returning after combat can start with the player inside.
export function chestSolid(x, y, actor = null) {
  const r = S.r;
  function blocks(cx, cy, w, h) {
    const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
    if (!actor) return dx < w && dy < h;
    if (dx >= w + 4 || dy >= h + 4) return false;
    return dx + dy < Math.abs(actor.x - cx) + Math.abs(actor.y - cy);
  }
  if (r.t === "trueTreasure") return !r.active && blocks(120, 84, 14, 12);
  return r.t === "treasure" && r.chests.some((c, i) =>
    !(r.active && i === r.chosen) && blocks(c.x, c.y + 1, 7, 6));
}

// A marked boss door needs explicit confirmation even without a map.
export function bossGate(s, i) {
  const next = s.r.nb[i];
  return s.floor === 2 && next?.t === "boss" && !next.clr;
}
function nearGate(s) {
  if (!s.r.open) return -1;
  return s.r.nb.findIndex((_, i) => bossGate(s, i) &&
    D(s.x, s.y, i < 2 ? 120 : i === 2 ? 16 : 224, i === 0 ? 16 : i === 1 ? 160 : 88) < 30);
}

// An interrupted encounter starts again, but a claimed chest stays resolved.
export function enterSpecial(r) {
  // Clear lingering combat particles on entry, including during a fast transition.
  S.ps = [];
  if (r.t === "treasure" || r.t === "trueTreasure") {
    r.open = !r.active;
    if (r.active) awaken(r);
    else if (!r.clr) toast(r.t === "treasure" ? "CHOOSE ONE CHEST" : "TRUE TREASURE");
    return true;
  }
  if (!r.clr && r.distortion) {
    toast(r.distortion === "fault" ? "FAULT LINES" : "INVERTED CURRENT");
  }
  return false;
}

// The large chest is a voluntary fight. Both encounters lock the exits.
function awaken(r) {
  const big = r.t === "trueTreasure";
  const e = mk(big ? "trueMimic" : "mimic", big ? 120 : r.chests[r.chosen].x, big ? 82 : 88);
  e.aw = 1;
  S.es.push(e);
  S.hint = null;
  r.active = true;
  r.open = false;
  sfx(130, 0.4, "sawtooth", 0.05, -70);
  toast(big ? "THE TRUE MIMIC" : "THE CHEST BITES BACK");
}

// Resolve the choice before opening a Binding overlay, including on a full loadout.
function reward(id) {
  S.r.openedAt = S.t;
  if (id === "binding") {
    S.picks = 1;
    pickScr();
  } else if (id === "coins") {
    S.coins += 12;
    toast("+12 COINS");
  } else if (id === "health") {
    if (heal(4)) toast("HEALTH RESTORED");
    else { S.coins += 6; toast("FULL HEALTH  +6 COINS"); }
  } else grantWeapon(id);
}

export function interactFloor2() {
  if (S?.floor !== 2 || S.mode !== "play") return false;
  const gate = nearGate(S), r = S.r;
  if (gate >= 0) {
    enter(r.nb[gate], gate ^ 1);
    return true;
  }
  if (r.clr || r.active) return false;
  if (r.t === "trueTreasure" && D(S.x, S.y, 120, 82) < 28) {
    awaken(r);
    return true;
  }
  if (r.t !== "treasure" || r.chosen !== null) return false;
  const i = r.chests.findIndex((c) => D(c.x, c.y, S.x, S.y) < 26);
  if (i < 0) return false;
  r.chosen = i;
  S.hint = null;
  if (r.chests[i].bite) awaken(r);
  else {
    r.clr = true;
    reward(r.chests[i].reward);
  }
  return true;
}

// An empty, unopened treasure room is never an automatic clear.
export function clearTreasure(s) {
  const r = s.r;
  if (!["treasure", "trueTreasure"].includes(r.t)) {
    if (r.t === "boss") { s.eb = []; s.faults = []; }
    return false;
  }
  if (!r.active) return true;
  r.active = false;
  r.open = r.clr = true;
  s.eb = [];
  s.faults = [];
  s.decoys = [];
  s.iv = Math.max(s.iv, 1);
  if (r.t === "treasure") reward(r.chests[r.chosen].reward);
  else {
    r.trueMimicDefeated = true;
    const pool = WEAPONS.slice(1).filter((id) => !s.weapons.includes(id));
    grantWeapon(pool.length ? pool[RI(pool.length)] : "kunai");
    s.coins += 15;
    heal(2);
    toast("TRUE TREASURE  +15 COINS");
  }
  return true;
}

// Reuse Floor I's interaction box. Keep attack cues in the arena while fighting.
export function updateFloor2(s, dt) {
  const r = s.r;
  s.decoys = s.decoys.filter((d) => (d.l -= dt) > 0 && D(d.x, d.y, s.x, s.y) > 21 &&
    !s.sh_.some((b) => D(d.x, d.y, b.x, b.y) < 14));
  if (s.mode !== "play") return;
  if (r.open && !r.warned && r.nb.some((_, i) => bossGate(s, i))) {
    r.warned = true;
    toast("BOSS BEYOND THE SEAL");
  }
  if (nearGate(s) >= 0) s.hint = { a: "BOSS / THE CARTOGRAPHER", b: "[E] ENTER WHEN READY" };
  else if (r.t === "trueTreasure" && !r.clr && !r.active && D(s.x, s.y, 120, 82) < 28)
    s.hint = { a: "SOMETHING STIRS INSIDE", b: "[E] BREAK THE SEAL" };
  else if (r.t === "treasure" && !r.active) {
    const i = r.chests.findIndex((c) => D(c.x, c.y, s.x, s.y) < 26);
    if (i < 0) return;
    const c = r.chests[i];
    s.hint = r.clr ? { a: i === r.chosen ? "OPENED" : "SEALED", b: "YOUR CHOICE IS FINAL" }
      : { a: c.bite ? "SCRATCHED LID" : "INTACT SEAL", b: "[E] OPEN AND SEAL THE OTHER" };
  }
}
