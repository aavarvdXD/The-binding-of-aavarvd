// Player movement/aim/fire, damage (Paper Aegis, Bug Report) and heart pickups.
import { S } from "./state.js";
import { D } from "./util.js";
import { K, mx, my, md } from "./input.js";
import { sfx } from "./audio.js";
import { has } from "./bindings.js";
import { itemCount } from "./items.js";
import { chestSolid } from "./floor2.js";
import { npcSolid } from "./shops.js";
import { SV, save } from "./save.js";
import { blk } from "./rooms.js";
import { fire } from "./projectiles.js";
import { part } from "./effects.js";
// Move with wall sliding (corner-forgiving hitbox).
export function mvP(dx, dy) {
  const q = (x, y, r = 4) =>
    blk(x - r, y - r, 1) ||
    blk(x + r, y - r, 1) ||
    blk(x - r, y + r, 1) ||
    blk(x + r, y + r, 1) ||
    (S.floor === 2 && chestSolid(x, y, S)) ||
    npcSolid(x, y); // the bound shopkeeper blocks you (fixed size: no corner squeezing)
  if (!q(S.x + dx, S.y)) S.x += dx;
  else if (Math.abs(dx) > 0.1) {
    for (let r = 3; r >= 1; r--)
      if (!q(S.x + dx, S.y, r)) {
        S.x += dx;
        break;
      }
  }
  if (!q(S.x, S.y + dy)) S.y += dy;
  else if (Math.abs(dy) > 0.1) {
    for (let r = 3; r >= 1; r--)
      if (!q(S.x, S.y + dy, r)) {
        S.y += dy;
        break;
      }
  }
}
// Heal n hp. Blood caps healing at 75% of max health. Returns 1 if anything was healed.
export function heal(n) {
  const cap = has("blood") ? Math.floor(S.mh * 0.75) : S.mh;
  if (S.hp >= cap) return 0;
  S.hp = Math.min(cap, S.hp + n);
  return 1;
}
// mk = the attacker was Watcher-marked (unmarked attackers hit 25% harder while Watcher is active).
export function hurt(n, mk) {
  if (S.iv > 0 || S.mode != "play" || S.god) return;
  if (has("ascend") && S.asS > 0) {
    S.asS = 0;
    S.iv = 0.6;
    sfx(500, 0.3, "sine", 0.08, 600);
    part(S.x, S.y, "#ffd36b", 12);
    return;
  }
  if (has("aegis") && S.sh) {
    S.sh = 0;
    S.shT = 9;
    S.iv = 0.5;
    sfx(200, 0.2, "sine", 0.08, 300);
    part(S.x, S.y, "#7fd4ff", 10);
    return;
  }
  if (has("watch") && !mk) n *= 1.25;
  S.hp -= n * (has("curse") ? 2 : 1);
  S.dmgRoom = 1; // Ascension: this room no longer counts as clean
  S.iv = 1.1;
  S.shake = 5;
  sfx(110, 0.25, "sawtooth", 0.08, -60);
  part(S.x, S.y, "#ff5d73", 8);
  if (S.hp <= 0) {
    S.hp = 0;
    S.mode = "dead";
    SV.d++;
    save();
    S.deathDelay = 0.9;
  }
}
// Invulnerability timer, WASD movement, aiming (stored s.aimA: arrows/Space or mouse), firing.
export function updatePlayer(s, dt) {
  if (s.iv > 0) s.iv -= dt;
  let ix = (K.d || 0) - (K.a || 0),
    iy = (K.s || 0) - (K.w || 0);
  if (ix || iy) {
    const l = Math.hypot(ix, iy),
      v = (82 * (1 + 0.1 * itemCount("swift")) * dt) / l; // Swift Tonic (shop)
    mvP(ix * v, iy * v);
    s.mv += dt;
  }
  // Aim. s.aimA is the stored aim angle (radians). Arrow keys set it (s.ak = 1: keyboard owns the aim; releasing the keys
  // leaves it untouched). The mouse takes over only after it moves (input.js sets s.ak = 0) and then keeps s.aimA updated.
  const ax = (K.arrowright || 0) - (K.arrowleft || 0),
    ay = (K.arrowdown || 0) - (K.arrowup || 0),
    mouseA = Math.atan2(my - s.y, mx - s.x);
  if (ax || ay) {
    s.aimA = Math.atan2(ay, ax);
    s.ak = 1;
  } else if (!s.ak) s.aimA = mouseA;
  const fa = s.aimA;
  s.face =
    Math.abs(Math.cos(fa)) > Math.abs(Math.sin(fa))
      ? Math.cos(fa) < 0
        ? 2
        : 3
      : Math.sin(fa) < 0
        ? 1
        : 0;
  // Fire: arrows -> their direction; mouse button -> toward the cursor; Space -> the stored aim angle (never the mouse).
  let fireA = null;
  if (ax || ay) fireA = fa;
  else if (md) fireA = mouseA;
  else if (K[" "]) fireA = fa;
  if ((s.fd -= dt) <= 0 && fireA !== null) {
    fire(fireA);
    s.ft = 0.12;
  }
  if (s.ft > 0) s.ft -= dt;
}
export function updatePickups(s) {
  s.pk = s.pk.filter((p) => {
    if (D(p.x, p.y, s.x, s.y) < 9) {
      if (heal(1)) {
        sfx(700, 0.1, "sine", 0.05, 300);
        return 0;
      }
    }
    return 1;
  });
}
