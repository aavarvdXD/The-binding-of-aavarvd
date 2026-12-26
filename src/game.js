// Run lifecycle (start a run) and the main loop. upd() only orchestrates; each system lives in its own module.
import { difficulty, DIFFICULTIES } from "./difficulty.js";
import { RI } from "./util.js";
import { clearInput } from "./input.js";
import { updateFloor2 } from "./floor2.js";
import { updateDistortions } from "./distortions.js";
import { updateWeapons } from "./weapons.js";
import { S, setS, createState } from "./state.js";
import {
  gen,
  enter,
  updateRoomTransitions,
  checkStairs,
  checkRoomClear,
} from "./rooms.js";
import { SV } from "./save.js";
import { toast, hideOverlay, pickScr, deadScr } from "./ui.js";
import { updateBindings, calcMaxHealth } from "./bindings.js";
import { updatePlayer, updatePickups, heal } from "./player.js";
import { updateProjectiles, updateEnemyShots } from "./projectiles.js";
import { updateEnemies, reapEnemies } from "./enemies.js";
import { updateTelegraphs } from "./bosses.js";
import { updateCoins, updateShop } from "./shops.js";
import { updateShopUI } from "./shopui.js";
import { updateEffects } from "./effects.js";
import { draw } from "./renderer.js";
export function start(level = "normal") {
  clearInput();
  hideOverlay();
  setS(createState(gen()));
  S.difficulty = Object.hasOwn(DIFFICULTIES, level) ? level : "normal";
  S.shurikenAmmo = difficulty(S).ammo ? 100 : 0;
  enter(S.r, null);
  SV.r = SV.r || 0;
  toast("Survive. Break the rules.");
}
// Only run-level fields cross the stairs. Room effects and discovery start fresh.
export function descend() {
  if (!S || S.floor !== 1 || !S.won) return;
  const next = createState(gen(2, S));
  for (const key of ["hp", "mh", "items", "coins", "kname", "met", "resc",
    "keeperDead", "kills", "weapons", "weapon", "ammo", "respawns", "t",
    "difficulty", "shurikenAmmo"]) next[key] = S[key];
  calcMaxHealth(next);
  setS(next);
  clearInput();
  hideOverlay();
  enter(S.r, null);
  S.ban = { lines: ["FLOOR II", "THE DISTORTION"], col: "#7fe8ff", t: 0, l: 2 };
}

// Revive at the same spawn. Only previously cleared fights can repopulate.
export function respawn() {
  if (S?.mode !== "dead" || difficulty(S).permadeath) return;
  const lost = S.own.length && Math.random() < 0.5 ? Math.min(S.own.length, 1 + RI(3)) : 0;
  for (let i = 0; i < lost; i++) S.own.splice(RI(S.own.length), 1);
  calcMaxHealth(S);
  S.respawns++;
  S.rs.forEach((r, i) => {
    if (r.t === "fight" && r.clr && (i + S.respawns) % 2 === 0) {
      r.clr = r.open = false;
      r.repopulated = true;
    }
    if (r.t === "boss" && !r.clr && S.floor === 2) {
      r.o.clear();
      delete r.cv;
    }
  });
  Object.assign(S, { x: 120, y: 88, iv: 2, fd: 0, dis: {}, sh: 1, shT: 0,
    deathDelay: 0, rewardDelay: 0, mode: "play", ps: [], msg: [], picks: 1 });
  heal(S.mh);
  clearInput();
  hideOverlay();
  enter(S.rs[0], null);
  toast(lost ? lost + (lost === 1 ? " BINDING LOST" : " BINDINGS LOST") : "YOUR BINDINGS REMAIN");
}

function upd(dt) {
  const s = S;
  s.t += dt;
  // Countdown in game time so pause, restart and load cannot fire stale callbacks.
  for (const m of s.notices) if ((m.t -= dt) <= 0) toast(m.text);
  s.notices = s.notices.filter((m) => m.t > 0);
  if (s.mode === "dead" && s.deathDelay > 0 && (s.deathDelay -= dt) <= 0) deadScr();
  if (s.mode === "clr" && (s.rewardDelay -= dt) <= 0) return pickScr();
  if (s.mode == "play" || s.mode == "clr") {
    updateBindings(s, dt);
    updatePlayer(s, dt);
    updateRoomTransitions(s);
    if (checkStairs(s)) return;
    if (s.floor === 2) {
      updateDistortions(s, dt);
      updateWeapons(s, dt);
    }
    updateProjectiles(s, dt);
    updateEnemies(s, dt);
    updateTelegraphs(s, dt);
    reapEnemies(s);
    updateEnemyShots(s, dt);
    updatePickups(s);
    updateCoins(s, dt);
    updateShop(s, dt);
    checkRoomClear(s);
    if (s.floor === 2) updateFloor2(s, dt);
  }
  updateEffects(s, dt);
}
let last = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0);
  last = t;
  if (S && S.mode !== "paused") {
    if (S.mode == "shop") updateShopUI(dt); // the shop UI freezes the game
    else if (S.mode != "pick") upd(dt);
    draw();
  }
  requestAnimationFrame(loop);
}
export function startLoop() {
  requestAnimationFrame(loop);
}
