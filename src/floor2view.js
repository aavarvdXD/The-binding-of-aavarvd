// Floor II uses the same room, entity passes, stamp warnings and HUD as Floor I.
import { has } from "./bindings.js";
import { IM } from "./assets.js";
import { drawText } from "./shopview.js";
import { drawStamp } from "./effects.js";
import { bossGate } from "./floor2.js";
import { FIELD, BURST_TIME } from "./distortions.js";
import { WEAPONS } from "./weapons.js";
import { OY } from "./util.js";

function frame(g, key, x, y, w = IM[key].width, h = IM[key].height, index = 0, scale = 1) {
  g.drawImage(IM[key], index * w, 0, w, h, Math.round(x - w * scale / 2),
    Math.round(y - h * scale / 2), w * scale, h * scale);
}

// The chest rocks away from its committed aim, snaps shut, then springs forward.
// The long open-lid pause is the full-damage window. No extra layer over the shot path.
function drawMimic(g, e, k) {
  let x = e.x, y = e.y, open = false;
  switch (e.action) {
    case "awaken":
    case "enrage":
      open = Math.floor(k * 6) % 2;
      y -= Math.sin(k * Math.PI) * 5;
      break;
    case "stalk":
      y -= Math.abs(Math.sin(k * Math.PI * 2)) * 3;
      break;
    case "lunge": {
      const pull = Math.min(1, k * 1.5) * 7;
      x -= Math.cos(e.aim) * pull;
      y -= Math.sin(e.aim) * pull;
      open = k > 0.18 && k < 0.86;
      break;
    }
    case "charge":
      y -= Math.sin(k * Math.PI) * 4;
      break;
    case "slam":
      y -= Math.sin(Math.PI * k) * 9;
      open = k < 0.8;
      break;
    case "decoy":
      g.globalAlpha *= 1 - k * 0.85;
      break;
    case "shot":
      open = k > 0.45;
      break;
    case "recover":
      open = true;
      break;
  }
  frame(g, "bigChest", x, y, 16, 14, open ? 1 : 0, 2);
}

// Anchor the 82px cast and 68px hit cells to the idle sprite's feet.
// Use the first half of the cast for volleys and the high wing sweep for rings.
export function drawMajor(g, e, t) {
  const k = e.duration ? Math.min(1, Math.max(0, 1 - e.tm / e.duration)) : 0;
  if (e.t === "trueMimic") return drawMimic(g, e, k);
  if (["shot", "ring", "slam", "redraw"].includes(e.action)) {
    const sweep = e.action === "ring" || e.action === "redraw";
    const i = (sweep ? 6 : 0) + Math.min(5, Math.floor(k * 6));
    // The last four cells lift both feet, so their canvas origin changes.
    const offset = i < 6 ? -23 : i < 8 ? -19 : -2;
    frame(g, "cartCast", e.x, e.y + offset, 82, 82, i);
  } else if (e.fl > 0) {
    frame(g, "cartHit", e.x, e.y - 9, 68, 68, e.fl > 0.05 ? 0 : 6);
  } else if (e.action === "recover" && k < 0.4) {
    frame(g, "cartCast", e.x, e.y - 23, 82, 82, 12 + Math.floor(k * 7.5));
  } else frame(g, "cartographer", e.x, e.y, 68, 68, Math.floor(t * 7) % 6);
}

// Use a translucent copy of the actual arriving sprite or block, like Reflection.
function preview(g, e) {
  const k = 1 - e.tm / e.duration;
  g.save();
  if (e.action === "blink") {
    g.globalAlpha = 0.2 + k * 0.65;
    frame(g, "riftling", e.target.x, e.target.y, 16, 16, e.dir);
  } else if (e.action === "decoy") {
    frame(g, "bigChest", e.target.x, e.target.y - Math.sin(k * Math.PI) * 4, 16, 14, 0, 2);
  } else if (e.action === "redraw") {
    g.globalAlpha = 0.22 + 0.5 * k + Math.sin(k * 30) * 0.15;
    for (const tile of e.layout) {
      const [x, y] = tile.split(",").map(Number);
      g.drawImage(IM.dun, 112, 48, 16, 16, x * 16, y * 16, 16, 16);
    }
  }
  g.restore();
}

// Flow stays inside the physics bounds. Stagger flakes so they never form a row.
function drawCurrent(g, t, dir) {
  const h = FIELD.bottom - FIELD.top, w = FIELD.right - FIELD.left;
  g.save();
  g.fillStyle = "rgba(90,150,255,0.13)";
  g.fillRect(FIELD.left, FIELD.top, w, h);
  for (let i = 0; i < 22; i++) {
    const d = (t * (34 + i % 4 * 7) + 57 * i) % h;
    const y = dir > 0 ? FIELD.top + d : FIELD.bottom - d;
    g.globalAlpha = 0.65 * Math.min(1, d / 12, (h - d) / 12);
    frame(g, "drift", FIELD.left + 3 + (i * 23) % (w - 6), y, 8, 8, i % 3);
  }
  g.restore();
}

// RockSpike is ten 54x48 cells. Half-size natural faults fit the 28px stamp.
function drawFault(g, f) {
  if (f.age < f.delay) return drawStamp(g, f.x, f.y, f.age, f.delay, f.radius);
  const i = Math.min(9, Math.floor((f.age - f.delay) * 10 / BURST_TIME));
  frame(g, "burst", f.x, f.y - (f.radius > 14 ? 6 : 3), 54, 48, i, f.radius > 14 ? 1 : 0.5);
}

// A twitch betrays a mimic. The unchosen lid goes dark as the other opens.
function treasure(g, r, t) {
  if (r.t === "trueTreasure" && !r.active) {
    frame(g, "bigChest", 120, 82, 16, 14, r.clr ? 1 : 0, 2);
  }
  if (r.t !== "treasure") return;
  r.chests.forEach((c, i) => {
    const selected = r.chosen === i, sealed = r.chosen !== null && !selected;
    if (selected && r.active) return;
    const y = c.y + (c.bite && r.chosen === null && Math.floor(t * 7) % 12 === 0 ? -2 : 0);
    g.globalAlpha = sealed ? 0.35 : 1;
    // The finish follows the pedestal, independent of the hidden roll.
    g.drawImage(IM.dz, i * 32 + (selected ? 16 : 0), 128, 16, 16, c.x - 8, y - 8, 16, 16);
    g.globalAlpha = 1;
    if (!selected || !r.clr || r.openedAt == null) return;
    const age = t - r.openedAt;
    if (age >= 1.5) return;
    const cy = Math.round(y - 12 - 12 * Math.min(1, age * 4));
    g.globalAlpha = Math.min(1, (1.5 - age) * 3);
    if (c.reward === "coins") g.drawImage(IM.dz, 96, 128, 16, 16, c.x - 8, cy - 8, 16, 16);
    else frame(g, { binding: "gem", health: "heart" }[c.reward] || c.reward, c.x, cy);
    g.globalAlpha = 1;
  });
}

export function drawFloor2(g, s) {
  const { r, t } = s;
  if (r.distortion === "current" && !r.clr) drawCurrent(g, t, r.direction);
  for (const trap of s.traps) {
    g.globalAlpha = trap.age < (has("quickset", "caltrop") ? 0.15 : 0.35) ? 0.45 : 1;
    frame(g, "caltrop", trap.x, trap.y);
    g.globalAlpha = 1;
  }
  for (const f of s.faults) drawFault(g, f);
  const firing = s.es.some((e) => e.t === "trueMimic" && e.action === "shot" && e.tm < e.duration * 0.55);
  for (const d of s.decoys) {
    if (s.es.some((e) => e.action === "decoy" && d.x === e.target.x && d.y === e.target.y)) continue;
    g.globalAlpha = 0.65 * Math.min(1, d.l * 2);
    frame(g, "bigChest", d.x, d.y, 16, 14, firing ? 1 : 0, 2);
  }
  g.globalAlpha = 1;
  for (const e of s.es) if (["blink", "decoy", "redraw"].includes(e.action)) preview(g, e);
  treasure(g, r, t);
  if (!r.open) return;
  for (let i = 0; i < 4; i++) if (bossGate(s, i)) {
    const x = i < 2 ? 120 : i === 2 ? 10 : 230, y = i === 0 ? 10 : i === 1 ? 166 : 88;
    frame(g, "i19", x, y);
  }
}

// The pack animates NinjaGreen. Use the three corresponding NinjaDark cloth
// colours from the player sheet, keeping the original pose and outline pixels.
let poses;
function attackPoses() {
  if (poses) return poses;
  poses = document.createElement("canvas");
  poses.width = poses.height = 128;
  const ctx = poses.getContext("2d");
  ctx.drawImage(IM.attack, 0, 0);
  const pixels = ctx.getImageData(0, 0, 128, 128), data = pixels.data;
  const cloth = { 0xa8a129: [95, 113, 96], 0x56864c: [78, 72, 74], 0x345a52: [59, 54, 67] };
  for (let i = 0; i < data.length; i += 4) {
    const color = cloth[(data[i] << 16) | (data[i + 1] << 8) | data[i + 2]];
    if (color) data.set(color, i);
  }
  ctx.putImageData(pixels, 0, 0);
  return poses;
}

// CharacterAnimated/Weapon/Preview.gif layers a centred 64px weapon over a
// 32px pose. Both sheets use the same columns (down/up/left/right) and rows.
export function drawSlash(g, swing) {
  const dx = Math.cos(swing.a), dy = Math.sin(swing.a);
  const face = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
  const row = Math.min(3, Math.floor(swing.age * 4 / swing.duration));
  const x = Math.round(swing.x), y = Math.round(swing.y) - 2;
  g.drawImage(attackPoses(), face * 32, row * 32, 32, 32, x - 16, y - 16, 32, 32);
  g.drawImage(IM.blade, face * 64, row * 64, 64, 64, x - 32, y - 32, 64, 64);
}

// Keep the weapon in the gap between Binding icons and coins.
export function floorHud(g, s) {
  const id = s.weapon;
  const label = id === "kunai" ? "KUNAI " + s.ammo : id.toUpperCase();
  drawText(g, WEAPONS.indexOf(id) + 1 + " " + label, 69, 13, "#ffd36b");
  if (s.r.t === "start" && !s.won && !s.ban)
    drawText(g, s.mapGuide ? "1-4 WEAPONS   P PAUSE" : s.keeperDead ? "REMEMBER YOUR ROUTE" : "MAP GUIDE AT THE SHOP", 120, OY + 151, "#bdb2d6", "#07050c", "center");
}
