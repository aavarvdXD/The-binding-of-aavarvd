// One equipped weapon. The original volley stays available without ammunition.
import { S } from "./state.js";
import { D, R, isNeutral } from "./util.js";
import { has, damageEnemy, volleyDamage, chain, maybeHole } from "./bindings.js";
import { blk } from "./rooms.js";
import { toast } from "./ui.js";
import { sfx, bladeSound } from "./audio.js";
import { hitKeeper } from "./shops.js";

export const WEAPONS = ["shuriken", "kunai", "caltrop", "katana"];
const AMMO_MAX = 36, TRAP_LIMIT = 6, REACH = 23;

export function equip(slot) {
  const id = WEAPONS[slot - 1];
  if (!S.weapons.includes(id)) return toast("WEAPON NOT FOUND");
  if (id === "kunai" && !S.ammo) return toast("NO KUNAI LEFT");
  S.weapon = id;
}

// Duplicate treasure becomes coins. A shop never charges for a duplicate.
export function grantWeapon(id, purchase = false) {
  if (S.weapons.includes(id) && (id !== "kunai" || S.ammo >= AMMO_MAX)) {
    if (purchase) return false;
    S.coins += 10;
    toast("DUPLICATE  +10 COINS");
    return true;
  }
  if (!S.weapons.includes(id)) S.weapons.push(id);
  if (id === "kunai") S.ammo = Math.min(AMMO_MAX, S.ammo + (has("reserve", "kunai") ? 16 : 12));
  S.weapon = id;
  toast("[" + (WEAPONS.indexOf(id) + 1) + "] " + id.toUpperCase() + " EQUIPPED");
  return true;
}

// Melee and trap hits use the same on-hit rules as the original projectile.
function strike(e, attack) {
  const weapon = attack.melee ? "katana" : "caltrop";
  if (e.t === "mimic") e.aw = 1;
  if (!damageEnemy(e, attack.dmg)) return;
  if (attack.charged) {
    attack.charged = false;
    chain(e, attack.dmg * 1.5, attack.x, attack.y);
  }
  maybeHole(e.x, e.y);
  if (attack.melee && has("edge", weapon)) S.iv = Math.max(S.iv, 0.25);
}

// Sample the line to the target so a slash cannot cut through a wall.
function inArc(s, target, a) {
  const dx = target.x - s.x, dy = target.y - s.y;
  const d = Math.hypot(dx, dy);
  if (d > REACH + (has("reach", "katana") ? 4 : 0) + target.r || dx * Math.cos(a) + dy * Math.sin(a) < Math.cos(0.95) * d) return false;
  for (let n = 2; n < d; n += 2)
    if (blk(s.x + dx * n / d, s.y + dy * n / d, 0)) return false;
  return true;
}

export function weaponAttack(s, a, charged) {
  const attack = { x: s.x, y: s.y, charged, dmg: volleyDamage(1) };
  if (s.weapon === "kunai") {
    const speed = has("needle") ? 277 : 205;
    const count = Math.min(s.ammo, has("twin") ? 3 : 1);
    for (let i = 0; i < count; i++) {
      const angle = a + (i - (count - 1) / 2) * 0.22 + (has("hot") ? R(-0.14, 0.14) : 0);
      s.sh_.push({ x: s.x, y: s.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        weapon: "kunai", hits: [], r: 3, dmg: volleyDamage(count) * 3.5, h: [], gen: 0,
        l: 1.25, b: 0, lt: charged && i === 0 });
    }
    if ((s.ammo -= count) === 0) { s.weapon = "shuriken"; toast("KUNAI EMPTY  /  SHURIKEN"); }
  } else if (s.weapon === "caltrop") {
    s.fd *= 1.5;
    s.traps.push({ ...attack, dmg: attack.dmg * 3, age: 0, hits: [] });
    if (s.traps.length > TRAP_LIMIT) s.traps.shift();
  } else {
    s.fd *= has("tempo") ? 1.32 : 1.65;
    // Four 100 ms poses from the weapon preview. Frenzy can shorten the cycle.
    s.slash = { ...attack, dmg: attack.dmg * 5.5, melee: true, a, age: 0,
      duration: Math.min(0.4, s.fd), hits: [] };
    return;
  }
  sfx(310, 0.1, "triangle", 0.05, -210);
}

// Follow the player's position, lock the swing direction and only deal damage
// on the sweep. A moving target can enter the arc, but cannot be struck twice.
function updateSlash(s, dt) {
  const swing = s.slash;
  const prev = swing.age;
  swing.age += dt;
  swing.x = s.x;
  swing.y = s.y;
  const start = swing.duration / 4;
  if (prev < start && swing.age >= start) bladeSound();
  if (prev < 2 * start && swing.age >= start) {
    for (const e of s.es) {
      if (e.sp > 0 || e.hp <= 0 || e.inv > 0 || swing.hits.includes(e.id) ||
          (e.t === "spirit" && e.st === 1) || !inArc(s, e, swing.a)) continue;
      swing.hits.push(e.id);
      strike(e, swing);
    }
    if (s.npc?.t === "bound" && !swing.hitKeeper && inArc(s, s.npc, swing.a)) {
      swing.hitKeeper = true;
      hitKeeper({ ...swing, x: s.npc.x, y: s.npc.y, r: 1 });
    }
    s.decoys = s.decoys.filter((d) => !inArc(s, d, swing.a));
    if (!swing.parried && has("parry", "katana")) {
      const index = s.eb.findIndex((b) => inArc(s, { ...b, r: 0 }, swing.a));
      if (index >= 0) {
        s.eb.splice(index, 1);
        swing.parried = true;
        sfx(770, 0.12, "triangle", 0.06, 320);
      }
    }
  }
  if (swing.age >= swing.duration) s.slash = null;
}

// Snares can catch three distinct targets, never a stationary target three times.
export function updateWeapons(s, dt) {
  if (s.slash) updateSlash(s, dt);
  s.traps = s.traps.filter((trap) => {
    trap.age += dt;
    if (trap.age < (has("quickset", "caltrop") ? 0.15 : 0.35)) return true;
    if (trap.age >= (has("barbs", "caltrop") ? 24 : 14)) return false;
    for (const e of s.es) {
      if (e.sp > 0 || isNeutral(e) || e.hp <= 0 || e.inv > 0 || trap.hits.includes(e.id) ||
          (e.t === "spirit" && e.st === 1) || D(e.x, e.y, trap.x, trap.y) > e.r + (has("spread", "caltrop") ? 9 : 5)) continue;
      strike(e, trap);
      trap.hits.push(e.id);
      if (has("snare", "caltrop") && !e.major) e.root = 0.65;
      if (!has("snare", "caltrop") || trap.hits.length >= 3) return false;
    }
    return true;
  });
}
