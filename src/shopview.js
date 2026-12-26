// Drawing for the shop system: the shop interior (furniture from the pack's TilesetElement.png on a wooden floor),
// NPCs (shopkeeper / bound shopkeeper), coins and the interaction prompt. The dialogue and menus are in shopui.js.
import { IM } from "./assets.js";
import { S } from "./state.js";
import { W, H, OY, D } from "./util.js";
// The pack's NormalFont is designed on a 9px grid (every glyph is a whole number of pixels at 9px) but its space glyph is
// 1px wide, so text is drawn word by word with a 4px gap and pixel-snapped positions.
export const FONT = "9px NormalFont";
const GAP = 4;
export function textW(g, t) {
  g.font = FONT;
  return Math.round(t.split(" ").reduce((a, w, i) => a + g.measureText(w).width + (i ? GAP : 0), 0));
}
// Draw t with its top-left (or centre / right edge) at x,y. shadow = optional 1px drop shadow colour.
export function drawText(g, t, x, y, col = "#fff", shadow = null, align = "left") {
  g.save();
  g.font = FONT;
  g.textAlign = "left";
  g.textBaseline = "top";
  let cx = align == "center" ? x - textW(g, t) / 2 : align == "right" ? x - textW(g, t) : x;
  for (const w of t.split(" ")) {
    if (shadow) {
      g.fillStyle = shadow;
      g.fillText(w, Math.round(cx) + 1, Math.round(y) + 1);
    }
    g.fillStyle = col;
    g.fillText(w, Math.round(cx), Math.round(y));
    cx += g.measureText(w).width + GAP;
  }
  g.restore();
}
// Furniture placed in the shop: [source x, y, w, h in TilesetElement.png, destination x, y in the room]. Keep the collision
// tiles in shops.js (SHOP_SOLID) in sync when you move things.
const FURNITURE = [
  [160, 112, 32, 32, 24, 16], // left: wide shelf
  [64, 112, 16, 32, 56, 16], // left: bookshelf
  [48, 112, 16, 32, 168, 16], // right: bookshelf
  [128, 111, 32, 34, 184, 14], // right: big bookshelf with books
  [16, 32, 16, 16, 64, 0], // sign on the back wall
  [208, 64, 48, 48, 96, 100], // rug in front of the counter
  [32, 161, 48, 16, 96, 64], // the counter
  [96, 52, 15, 26, 80, 54], // lamp left of the counter
  [96, 52, 15, 26, 145, 54], // lamp right of the counter
  [0, 118, 16, 28, 18, 122], // plant
  [64, 16, 16, 16, 40, 140], // barrels
  [64, 16, 16, 16, 56, 140],
  [64, 16, 16, 16, 184, 144],
  [144, 32, 16, 16, 200, 140], // crates
  [0, 0, 16, 16, 204, 124],
];
// Wooden plank floor + warm wall tint + furniture, baked into the shop's room image (renderer.bake calls this last).
export function bakeShop(q) {
  for (let y = 16; y < 160; y += 8) {
    const row = (y - 16) / 8;
    q.fillStyle = row % 2 ? "#6a4426" : "#73492a";
    q.fillRect(16, y, 208, 8);
    q.fillStyle = "#4a2c18"; // seam below every plank row
    q.fillRect(16, y + 7, 208, 1);
    q.fillStyle = "#83583a"; // light top edge
    q.fillRect(16, y, 208, 1);
    for (let x = 16 + ((row * 37) % 40); x < 224; x += 40) {
      q.fillStyle = "#4a2c18"; // plank end joints
      q.fillRect(x, y, 1, 7);
    }
  }
  q.fillStyle = "rgba(120,64,24,0.35)"; // warm tint over the stone walls
  for (let i = 0; i < 15; i++) for (let j = 0; j < 11; j++) if (i == 0 || j == 0 || i == 14 || j == 10) q.fillRect(i * 16, j * 16, 16, 16);
  for (const [sx, sy, sw, sh, dx, dy] of FURNITURE) q.drawImage(IM.elem, sx, sy, sw, sh, dx, dy, sw, sh);
}
export function drawCoins(g, s, tt) {
  for (const c of s.cn) {
    const x = Math.round(c.x - 5), y = Math.round(c.y - 5 + Math.sin(tt * 6 + c.x) * 1.2);
    if (c.ammo) g.drawImage(IM.shur, x, y, 10, 10);
    else g.drawImage(IM.dz, 96, 128, 16, 16, x, y, 10, 10);
  }
}
// Dim + cobwebs + a CLOSED sign while the shop is abandoned (before the shopkeeper is rescued, or forever if he was killed).
export function drawShop(g, s) {
  if (s.r.t != "shop" || s.resc) return;
  g.fillStyle = "rgba(5,3,10,0.4)";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(220,220,235,0.35)";
  for (let i = 1; i <= 4; i++)
    for (const [cx, cy, sx] of [[16, 16, 1], [224, 16, -1]]) {
      g.beginPath();
      g.moveTo(cx + sx * i * 5, cy);
      g.lineTo(cx, cy + i * 5);
      g.stroke();
    }
  drawText(g, "- CLOSED -", 120, 84, "#e7c08a", "#3a1800", "center");
}
// The shopkeeper (OldMan sheet) behind his counter, and the bound shopkeeper (BoundOldMan sheet): 16x16 frames, columns
// down/up/left/right. The bound one flashes when hit and shows a small health bar once hurt.
export function drawNpc(g, s, n, tt) {
  const bound = n.t == "bound",
    dx = s.x - n.x,
    dy = s.y - n.y,
    dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0, // faces the player
    x = Math.round(n.x - 8 + (bound && Math.sin(tt * 12) > 0.85 ? 1 : 0)),
    y = Math.round(n.y - 8 + Math.sin(tt * (bound ? 9 : 2)) * (bound ? 0.6 : 0.5));
  g.save();
  if (bound && n.fl > 0) g.filter = "brightness(3)";
  g.drawImage(bound ? IM.bound : IM.keeper, dir * 16, 0, 16, 16, x, y, 16, 16);
  g.restore();
  if (bound) {
    if (n.hp < n.mhp) {
      g.fillStyle = "#300";
      g.fillRect(x + 1, y - 5, 14, 2);
      g.fillStyle = "#f45";
      g.fillRect(x + 1, y - 5, (14 * Math.max(0, n.hp)) / n.mhp, 2);
    } else if (Math.floor(tt * 2) % 2) {
      drawText(g, "HELP!", n.x, y - 12, "#ffd23f", "#3a1800", "center");
    }
  } else if (D(s.x, s.y, n.x, n.y + 8) < 44) g.drawImage(IM.uiBubble, (Math.floor(tt * 3) % 4) * 20, 0, 20, 16, x - 2, y - 14, 20, 16); // "..." bubble
}
// Bottom prompt next to something interactive: "NAME  [E] TALK", "NAME IS BOUND  [E] UNTIE HIM".
export function drawShopHint(g, s) {
  const h = s.hint;
  if (!h) return;
  const y0 = OY + H - 30;
  g.fillStyle = "rgba(7,4,12,0.9)";
  g.fillRect(4, y0, W - 8, 26);
  g.strokeStyle = "#6b4bb0";
  g.strokeRect(4.5, y0 + 0.5, W - 9, 25);
  drawText(g, h.a, 9, y0 + 4, "#ffd36b");
  drawText(g, h.b, 9, y0 + 14, "#7fe8ff");
}
