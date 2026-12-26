// The shop interface, Undertale style: talk to the shopkeeper (E) and a dialogue box opens at the bottom (face, name tab,
// typewriter text), followed by a Buy / Talk / Leave menu and a wood-panel item list with a Yes/No confirmation.
// Everything is drawn on the canvas from the pack's "Theme Wood" + dialog art and its NormalFont (assets.js loads it).
// While it is open S.mode is "shop": the game is frozen, input goes to shopKey() / shopClick(), time to updateShopUI().
// Controls: arrows / WASD move, E / Enter / Space / Z confirm (or finish the text), Esc / X / Q back, mouse hover + click.
import { S } from "./state.js";
import { IM } from "./assets.js";
import { BM } from "./bindings.js";
import { ITEMS } from "./items.js";
import { sfx, playShopMusic, stopShopMusic } from "./audio.js";
import { mx, my } from "./input.js";
import { RI, W, H, OY } from "./util.js";
import { tryBuy, RESCUE_COINS } from "./shops.js";
import { FONT, drawText, textW } from "./shopview.js";
const DX = 4, DW = 232, DY = OY + H - 61; // dialogue box (232x58)
const TX = DX + 54, TW = 168; // text area inside it
const MENU = ["Buy", "Talk", "Leave"];
const mc = document.createElement("canvas").getContext("2d");
const pickOne = (a) => a[RI(a.length)];
const wrap = (t, w) => {
  mc.font = FONT;
  const out = [];
  let l = "";
  for (const word of t.split(" ")) {
    if (l && textW(mc, l + " " + word) > w) {
      out.push(l);
      l = word;
    } else l = l ? l + " " + word : word;
  }
  if (l) out.push(l);
  return out;
};

// ---- dialogue content
const GREET = ["Welcome back!", "Take your time. Everything is for sale.", "Looking for something special?", "Ah, my favourite customer."];
const BYE = ["Come back anytime!", "Stay alive out there.", "Mind the skeletons!"];
const THANKS = ["Thank you!", "Pleasure doing business.", "A fine choice."];
function talkLines() {
  if (S.floor === 2) return [
    "The Map Guide shows nearby routes. The red seal marks the Cartographer.",
    "Scratches on a lid? Something inside might be hungry.",
    "The current bends their shots too. Let the arrows work for you.",
    "Wait for the big chest to open its jaws. The shell is much harder to cut.",
  ];
  const a = [
    "This place used to be so quiet. Then the skeletons started wandering in.",
    "Bindings are fragments of broken rules. Some only ever turn up in shops like mine.",
    "Careful with the Auditor. It switches your Bindings off, you know.",
    "I restock whenever I feel like it. You will never see the same shelves twice.",
    "Coins do not grow on skeletons. Well... sometimes they do.",
  ];
  if (S.coins < 5) a.push("Empty pockets? Defeat a few more monsters and come back.");
  if (S.rs.find((r) => r.t == "kidnap")?.host) a.push("Sorry about the skeletons. They were not that rude until you hit them.");
  if (S.kname == "Aavarvd")
    a.push(
      "Strange... everyone down here seems to know my name.",
      "They say a soul called Aavarvd is trapped in the Unwritten. That is also what my mother called me.",
      "Do I look familiar to you? People keep saying I look like someone.",
    );
  return a;
}
// ---- state
const ui = () => S.sui;
function setText(t, typing) {
  const u = ui();
  u.txt = t;
  u.lines = wrap(t, TW);
  u.len = t.length;
  u.n = typing ? 0 : 1e9;
}
function say(lines, done) {
  const u = ui();
  u.q = lines.slice();
  u.done = done;
  u.st = "say";
  nextLine();
}
function nextLine() {
  const u = ui();
  if (!u.q.length) {
    const d = u.done;
    u.done = null;
    if (d) d();
    return;
  }
  setText(u.q.shift(), true);
}
function advance() {
  const u = ui();
  if (u.n < u.len) u.n = 1e9; // finish typing
  else nextLine();
}
function close() {
  stopShopMusic();
  S.sui = null;
  S.mode = "play";
}
function begin() {
  playShopMusic();
  S.mode = "shop";
  S.sui = { st: "say", sel: 0, txt: "", lines: [], len: 0, n: 0, q: [], done: null, lx: -1, ly: -1 };
}
function toMenu() {
  const u = ui();
  u.st = "menu";
  u.sel = 0;
}
// Talk to the shopkeeper (E in the open shop).
export function openShop() {
  begin();
  const first = !S.met;
  S.met = 1;
  say(
    first ? ["Ah, a customer! Welcome to my shop.", "I'm " + S.kname + ". Everything here is for sale."] : [pickOne(GREET)],
    toMenu,
  );
}
// Right after he is untied by hand (shops.rescue).
export function openThanks() {
  begin();
  S.met = 1;
  say(
    [
      "Thank you, thank you! I thought I was finished.",
      "I'm " + S.kname + ". My shop is open again. Come and see me there!",
      "Take this for your trouble. (+" + RESCUE_COINS + " coins)",
    ],
    close,
  );
}
const stock = () => S.r.stock || [];
const itemData = (it) => (it.k == "b" ? BM[it.id] : ITEMS[it.id]);
function describe() {
  const it = stock()[ui().sel];
  if (!it) return;
  const d = itemData(it);
  setText(it.sold ? "Sold out." : d.d + (it.k == "b" && d.shop ? " (Shop exclusive!)" : ""), false);
}
function chooseMenu(i) {
  const u = ui();
  if (i == 0) {
    u.st = "buy";
    u.sel = 0;
    describe();
  } else if (i == 1) {
    const t = talkLines();
    say([pickOne(t)], () => (ui().st = "menu"));
  } else say([pickOne(BYE)], close);
}
function askBuy() {
  const u = ui(),
    it = stock()[u.sel];
  if (!it) return;
  if (it.sold) return say(["That one's gone, I'm afraid."], backToBuy);
  u.st = "confirm";
  u.ysel = 0;
  setText("Buy " + itemData(it).n + " for " + it.price + " coins?", false);
}
function backToBuy() {
  ui().st = "buy";
  describe();
}
function doBuy() {
  const u = ui(),
    it = stock()[u.sel];
  tryBuy(it, (code) => {
    S.mode = "shop"; // (a Binding purchase may have opened the replace screen in between)
    const msg = code.startsWith("clash:")
      ? "That would not mix well with your " + code.slice(6) + "."
      : {
          ok: pickOne(THANKS),
          poor: "You can't afford that, friend.",
          owned: "You already carry that one.",
          sold: "That one's gone, I'm afraid.",
          wasted: "You look fine to me. Save your coins.",
          cancel: "Changed your mind? No problem.",
        }[code];
    say([msg], backToBuy);
  });
}
// ---- input
export function shopKey(e) {
  const u = ui();
  if (!u) return;
  const k = e.key.toLowerCase(),
    up = k == "arrowup" || k == "w",
    dn = k == "arrowdown" || k == "s",
    lf = k == "arrowleft" || k == "a",
    rt = k == "arrowright" || k == "d",
    ok = k == "e" || k == "enter" || k == " " || k == "z",
    bk = k == "escape" || k == "x" || k == "q";
  if (up || dn || lf || rt || ok || bk) e.preventDefault();
  if (u.st == "say") {
    if (ok || bk) advance();
  } else if (u.st == "menu") {
    if (up || lf) u.sel = (u.sel + 2) % 3;
    else if (dn || rt) u.sel = (u.sel + 1) % 3;
    else if (ok) chooseMenu(u.sel);
    else if (bk) chooseMenu(2);
    if (up || dn || lf || rt) sfx(500, 0.03, "square", 0.03);
  } else if (u.st == "buy") {
    const n = stock().length;
    if (up || lf) u.sel = (u.sel + n - 1) % n;
    else if (dn || rt) u.sel = (u.sel + 1) % n;
    else if (ok) return askBuy();
    else if (bk) return toMenu();
    if (up || dn || lf || rt) {
      sfx(500, 0.03, "square", 0.03);
      describe();
    }
  } else if (u.st == "confirm") {
    if (up || dn || lf || rt) u.ysel ^= 1;
    else if (ok) u.ysel == 0 ? doBuy() : backToBuy();
    else if (bk) backToBuy();
  }
}
// ---- layout (also used for mouse hit-testing)
const menuBtn = (i) => ({ x: 170, y: 70 + i * 17, w: 58, h: 14 });
const rowRect = (i) => ({ x: 16, y: 38 + i * 18, w: 130, h: 17 });
const yesNo = (i) => ({ x: 156 + i * 38, y: 112, w: 26, h: 16 });
const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
function hit() {
  const u = ui(),
    x = mx,
    y = my + OY; // mouse in canvas coordinates
  if (u.st == "menu") for (let i = 0; i < 3; i++) if (inside(menuBtn(i), x, y)) return i;
  if (u.st == "buy") for (let i = 0; i < stock().length; i++) if (inside(rowRect(i), x, y)) return i;
  if (u.st == "confirm") for (let i = 0; i < 2; i++) if (inside(yesNo(i), x, y)) return i;
  return -1;
}
export function shopClick() {
  const u = ui();
  if (!u) return;
  if (u.st == "say") return advance();
  const i = hit();
  if (i < 0) return;
  if (u.st == "menu") chooseMenu(i);
  else if (u.st == "buy") {
    u.sel = i;
    askBuy();
  } else if (u.st == "confirm") i == 0 ? doBuy() : backToBuy();
}
// ---- time: typewriter text, mouse hover
export function updateShopUI(dt) {
  const u = ui();
  if (!u) return;
  if (u.n < u.len) {
    const before = Math.floor(u.n);
    u.n += dt * 42;
    if (Math.floor(u.n) != before && Math.floor(u.n) % 2 == 0 && u.txt[Math.floor(u.n)] != " ") sfx(190 + RI(50), 0.025, "square", 0.014);
  }
  if (mx != u.lx || my != u.ly) {
    u.lx = mx;
    u.ly = my; // only when the mouse actually moved, so the keyboard keeps control otherwise
    const i = hit();
    if (i >= 0) {
      if (u.st == "menu") u.sel = i;
      else if (u.st == "buy" && u.sel != i) {
        u.sel = i;
        describe();
      } else if (u.st == "confirm") u.ysel = i;
    }
  }
}
// ---- drawing
// Nine-slice: corners l,t,r,b of the source stay, edges and centre stretch to w x h.
function nine(g, img, l, t, r, b, x, y, w, h) {
  const sw = img.width, sh = img.height, mw = sw - l - r, mh = sh - t - b;
  g.drawImage(img, 0, 0, l, t, x, y, l, t);
  g.drawImage(img, sw - r, 0, r, t, x + w - r, y, r, t);
  g.drawImage(img, 0, sh - b, l, b, x, y + h - b, l, b);
  g.drawImage(img, sw - r, sh - b, r, b, x + w - r, y + h - b, r, b);
  g.drawImage(img, l, 0, mw, t, x + l, y, w - l - r, t);
  g.drawImage(img, l, sh - b, mw, b, x + l, y + h - b, w - l - r, b);
  g.drawImage(img, 0, t, l, mh, x, y + t, l, h - t - b);
  g.drawImage(img, sw - r, t, r, mh, x + w - r, y + t, r, h - t - b);
  g.drawImage(img, l, t, mw, mh, x + l, y + t, w - l - r, h - t - b);
}
const text = drawText; // (g, t, x, y, colour, shadow, align)
const coin = (g, x, y) => g.drawImage(IM.dz, 96, 128, 16, 16, x, y, 8, 8);
function icon(g, it, x, y, size) {
  if (it.k == "b") g.drawImage(IM[BM[it.id].ic], 0, 0, 16, 16, x, y, size, size);
  else {
    const [k, sx, sy, sw, sh, sc] = ITEMS[it.id].ic,
      f = (size / 16) * (sc > 1.4 ? 0.9 : 1); // hearts are drawn big in the old shop; keep them inside the slot
    const dw = sw * Math.min(sc, 1.6) * f, dh = sh * Math.min(sc, 1.6) * f;
    g.drawImage(IM[k], sx, sy, sw, sh, Math.round(x + (size - dw) / 2), Math.round(y + (size - dh) / 2), dw, dh);
  }
}
const cursor = (g, x, y) => {
  // small right-pointing triangle (dark outline + white fill)
  g.fillStyle = "#161010";
  g.beginPath();
  g.moveTo(x, y + 1);
  g.lineTo(x + 8, y + 6);
  g.lineTo(x, y + 11);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  g.moveTo(x + 1, y + 3);
  g.lineTo(x + 5, y + 6);
  g.lineTo(x + 1, y + 9);
  g.fill();
};
function drawDialog(g, u) {
  const img = IM.uiDialog;
  g.drawImage(img, 0, 0, 70, 58, DX, DY, 70, 58);
  g.drawImage(img, 70, 0, 222, 58, DX + 70, DY, DW - 78, 58);
  g.drawImage(img, 292, 0, 8, 58, DX + DW - 8, DY, 8, 58);
  g.drawImage(IM.faceKeeper, DX + 6, DY + 13);
  text(g, S.kname, DX + 37, DY - 0.5, "#fff", "#3a1800", "center");
  let left = Math.floor(u.n);
  u.lines.slice(0, 4).forEach((ln, i) => {
    const part = left >= ln.length ? ln : ln.slice(0, Math.max(0, left));
    left -= ln.length + 1;
    if (part) text(g, part, TX, DY + 13 + i * 10, "#3a2a1a");
  });
  if (u.st == "say" && u.n >= u.len && Math.floor(performance.now() / 350) % 2)
    g.drawImage(IM.uiArrow, DX + DW - 22, DY + 40); // "press E" marker
}
function drawMenu(g, u) {
  nine(g, IM.uiPanel, 6, 6, 5, 5, 148, 62, 88, 62);
  MENU.forEach((label, i) => {
    const b = menuBtn(i),
      on = u.sel == i;
    nine(g, on ? IM.uiBtnHover : IM.uiBtn, 3, 3, 3, 3, b.x, b.y, b.w, b.h);
    text(g, label, b.x + b.w / 2 + 3, b.y + 3, "#fff", "#7a3a10", "center");
    if (on) cursor(g, b.x - 13, b.y + 1);
  });
}
function drawBuy(g, u) {
  nine(g, IM.uiPanel, 6, 6, 5, 5, 8, 28, 224, 106);
  nine(g, IM.uiList, 4, 4, 4, 4, 14, 34, 134, 94);
  nine(g, IM.uiList, 4, 4, 4, 4, 152, 34, 76, 94);
  stock().forEach((it, i) => {
    const r = rowRect(i),
      d = itemData(it),
      off = it.sold,
      can = S.coins >= it.price;
    g.globalAlpha = off ? 0.4 : 1;
    icon(g, it, r.x + 3, r.y + 0.5, 16);
    text(g, off ? "Sold out" : d.sn || d.n, r.x + 22, r.y + 5, "#f2eaf1", "#161010");
    if (!off) {
      text(g, String(it.price), r.x + r.w - 14, r.y + 5, can ? "#ffd36b" : "#ff6a6a", "#161010", "right");
      coin(g, r.x + r.w - 11, r.y + 4);
    }
    g.globalAlpha = 1;
  });
  const sel = stock()[u.sel];
  if (sel) nine(g, IM.uiFocus, 3, 3, 3, 3, rowRect(u.sel).x - 1, rowRect(u.sel).y - 1, rowRect(u.sel).w + 2, rowRect(u.sel).h + 2);
  if (sel) {
    const d = itemData(sel);
    g.drawImage(IM.uiCell, 0, 0, 16, 16, 172, 38, 32, 32);
    g.globalAlpha = sel.sold ? 0.4 : 1;
    icon(g, sel, 176, 42, 24);
    g.globalAlpha = 1;
    const nm = wrap(d.n, 68).slice(0, 3);
    nm.forEach((ln, i) => text(g, ln, 190, 72 + i * 9, "#f2eaf1", "#161010", "center"));
    if (it_exclusive(sel) && nm.length < 3) text(g, "Exclusive", 190, 99, "#ffad55", "#161010", "center");
    text(g, "Price: " + sel.price, 157, 108, "#ffd36b", "#161010");
    text(g, "You have: " + S.coins, 157, 117, "#f2eaf1", "#161010");
  }
}
const it_exclusive = (it) => it.k == "b" && BM[it.id].shop;
function drawConfirm(g, u) {
  nine(g, IM.uiPanel, 6, 6, 5, 5, 148, 104, 82, 32);
  [IM.uiYes, IM.uiNo].forEach((img, i) => {
    const b = yesNo(i);
    g.globalAlpha = u.ysel == i ? 1 : 0.7;
    g.drawImage(img, b.x, b.y);
    g.globalAlpha = 1;
    if (u.ysel == i) nine(g, IM.uiFocus, 3, 3, 3, 3, b.x - 3, b.y - 3, b.w + 6, b.h + 6);
  });
}
export function drawShopUI(g, s) {
  const u = s.sui;
  if (!u) return;
  g.save();
  g.fillStyle = "rgba(5,3,10,0.6)";
  g.fillRect(0, OY, W, H);
  if (u.st == "menu") drawMenu(g, u);
  if (u.st == "buy" || u.st == "confirm") drawBuy(g, u);
  if (u.st == "confirm") drawConfirm(g, u);
  drawDialog(g, u);
  g.restore();
}
