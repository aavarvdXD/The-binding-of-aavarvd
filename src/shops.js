// Shop & economy: the abandoned shop, the kidnapped shopkeeper (+ neutral skeletons), rescue (press E, or by exploring),
// killing the bound shopkeeper, coin drops, random stock and purchases. Dialogue/menus are in shopui.js, drawing in shopview.js.
// Room types added in rooms.gen: "shop" and "kidnap" (both start cleared + open, so doors never lock and no Binding is offered).
import { shopPrice, difficulty } from "./difficulty.js";
import { S } from "./state.js";
import { R, RI, D } from "./util.js";
import { SV } from "./save.js";
import { sfx } from "./audio.js";
import { BD, BM } from "./bindings.js";
import { ITEMS, buyItem } from "./items.js";
import { part } from "./effects.js";
import { mk } from "./enemies.js";
import { toast, offerBinding } from "./ui.js";
import { openShop, openThanks } from "./shopui.js";
export const RESCUE_COINS = 20; // thank-you money for freeing the shopkeeper by hand
export const KEEPER_HP = 8; // the bound shopkeeper can be shot
// [chance to drop, min coins, max coins]
const DROPS = {
  skull: [0.45, 1, 1],
  octo: [0.55, 1, 2],
  spirit: [0.6, 1, 2],
  skel: [0.5, 1, 2],
  mimic: [1, 3, 5],
  boss: [1, 12, 16],
  riftling: [0.65, 1, 2],
  cartographer: [1, 12, 16],
};
// Shop interior collision tiles ("col,row"): counter, shelves along the back wall, lamps, plant/barrels/crates (see shopview.js).
const SHOP_SOLID = [
  "6,4", "7,4", "8,4", "5,4", "9,4", // counter + lamp bases
  "1,1", "2,1", "3,1", "4,1", "1,2", "2,2", "3,2", "4,2", // left shelves
  "10,1", "11,1", "12,1", "13,1", "10,2", "11,2", "12,2", "13,2", // right shelves
  "1,8", "1,9", "2,9", "3,9", // plant + barrels (bottom left)
  "11,9", "12,9", "12,8", // barrel + crates (bottom right)
];
export const KEEPER_POS = { x: 120, y: 52 }; // where the shopkeeper stands behind his counter

// ---- floor generation: called at the end of rooms.gen()
export function assignSpecialRooms(L) {
  const c = L.filter((r) => r.t == "fight"); // never the spawn room or the boss room
  const shop = c.splice(RI(c.length), 1)[0],
    kid = c[RI(c.length)];
  shop.t = "shop";
  kid.t = "kidnap";
  for (const r of [shop, kid]) {
    r.o.clear();
    r.clr = true;
    r.open = true;
    r.mimic = 0;
  }
  for (const t of SHOP_SOLID) shop.o.add(t);
  kid.sk = 1 + RI(4); // 1-4 neutral skeletons
  kid.host = false; // true once the player has attacked one
}

// ---- entering a special room (called from rooms.enter)
export function setupSpecial(r) {
  if (r.t == "shop") {
    if (S.keeperDead) {
      if (!r.seen) toast("THE SHOP WILL NEVER REOPEN...");
    } else if (S.resc) {
      r.stock = r.stock || genStock();
      S.npc = { t: "keeper", x: KEEPER_POS.x, y: KEEPER_POS.y };
    } else if (!r.seen) toast("THE SHOP IS ABANDONED...");
  }
  if (r.t == "kidnap" && !r.done) {
    S.npc = { t: "bound", x: 120, y: 64, hp: KEEPER_HP, mhp: KEEPER_HP, r: 7, fl: 0, ect: 0 };
    for (let i = 0; i < r.sk; i++) {
      let p;
      do {
        p = { x: R(36, 204), y: R(84, 148) };
      } while (D(p.x, p.y, S.x, S.y) < 50);
      const e = mk("skel", p.x, p.y);
      e.host = r.host ? 1 : 0;
      S.es.push(e);
    }
  }
  r.seen = 1;
}

// ---- skeletons: neutral until the first one is attacked (called from bindings.damageEnemy)
export function provoke() {
  const r = S.r;
  if (r.t != "kidnap" || r.host) return;
  r.host = true;
  for (const e of S.es) if (e.t == "skel") e.host = 1;
  toast("THE SKELETONS TURN HOSTILE!");
  sfx(90, 0.4, "sawtooth", 0.08, -30);
  S.shake = Math.max(S.shake, 4);
}

// ---- the bound shopkeeper is solid (the player cannot walk through him) and can be shot
// Would moving the player to (x,y) walk into him? His box is 12x14, the player's 8x8. Only moves that get closer to him are
// blocked, so if you ever end up inside him you can still walk out.
export function npcSolid(x, y) {
  const n = S.npc;
  if (!n || n.t != "bound") return false;
  if (Math.abs(x - n.x) >= 10 || Math.abs(y - n.y) >= 11) return false; // no overlap
  return Math.abs(x - n.x) + Math.abs(y - n.y) < Math.abs(S.x - n.x) + Math.abs(S.y - n.y);
}
// Called for every player shot b (projectiles.js). Returns true if the shot struck the bound shopkeeper.
export function hitKeeper(b) {
  const n = S.npc;
  if (!n || n.t != "bound" || D(b.x, b.y, n.x, n.y) >= n.r + b.r) return false;
  if (b.ec && n.ect > 0) return true; // echoes pass through, hurting him at most 5x per second
  if (b.ec) n.ect = 0.2;
  n.hp -= b.dmg;
  n.fl = 0.12;
  part(b.x, b.y, "#ff5d73", 4, 50);
  sfx(200, 0.08, "square", 0.05, -60);
  if (n.hp <= 0) killKeeper();
  return true;
}
// The shopkeeper dies for good: no rescue, no shop for the rest of the run. S.keeperDead is what the planned "he was killed"
// ending after floor 3 should check.
function killKeeper() {
  const n = S.npc;
  S.keeperDead = 1;
  const kid = S.rs.find((r) => r.t == "kidnap");
  if (kid) kid.done = 1;
  part(n.x, n.y, "#ff5d73", 24, 90);
  part(n.x, n.y, "#ffd23f", 10, 60);
  S.npc = null;
  S.shake = Math.max(S.shake, 6);
  S.gl = 0.4;
  sfx(70, 0.7, "sawtooth", 0.1, -30);
  toast("YOU KILLED " + S.kname.toUpperCase() + "...");
}
// Per-frame timers for the bound shopkeeper's hit flash / echo cooldown, and the prompt shown next to NPCs.
export function updateShop(s, dt) {
  s.hint = null;
  if (s.npc && s.npc.t == "bound") {
    if (s.npc.fl > 0) s.npc.fl -= dt;
    if (s.npc.ect > 0) s.npc.ect -= dt;
  }
  if (s.mode != "play") return;
  const n = s.npc;
  if (s.r.t == "kidnap" && n && D(s.x, s.y, n.x, n.y) < 26)
    s.hint = { a: s.kname.toUpperCase() + " IS BOUND", b: "[E] UNTIE HIM" };
  else if (s.r.t == "shop" && n && n.t == "keeper" && nearKeeper())
    s.hint = { a: s.kname.toUpperCase(), b: "[E] TALK" };
}

// ---- rescue: manual (press E next to the shopkeeper, +coins) or automatic (every room except shop + boss discovered)
export function rescue(manual) {
  if (S.resc || S.keeperDead) return;
  S.resc = 1;
  const kid = S.rs.find((r) => r.t == "kidnap");
  if (kid) {
    kid.done = 1; // the encounter is over for the rest of the run
    kid.sk = 0;
  }
  if (S.r.t == "kidnap") {
    if (S.npc) part(S.npc.x, S.npc.y, "#ffd23f", 20, 80);
    S.npc = null;
    for (const e of S.es)
      if (e.t == "skel") {
        e.hp = 0; // the skeletons crumble
        e.noDrop = 1;
      }
  }
  sfx(660, 0.4, "triangle", 0.07, 600);
  if (manual) {
    S.coins += RESCUE_COINS;
    toast("THE SHOP IS NOW OPEN");
    openThanks(); // he thanks you (dialogue box), then the game continues
  } else {
    toast(S.kname.toUpperCase() + " ESCAPED!");
    toast("THE SHOP IS NOW OPEN");
  }
}
export function checkAutoRescue() {
  if (!S.resc && !S.keeperDead && S.rs.every((r) => r.vis || r.t == "shop" || r.t == "boss")) rescue(false);
}

// ---- random stock: 3 Bindings (regular or shop-exclusive, never ones you own) + 2 other items
export const clashing = (id) => {
  const o = id == "glass" ? "twin" : id == "twin" ? "glass" : null; // Shards and Twins exclude each other
  return o && S.own.includes(o) ? o : null;
};
function genStock() {
  if (S.floor === 2)
    return ["map", "kunai", "caltrop", "katana", "elixir"].map((id) => ({
      k: "i", id, price: shopPrice(S, ITEMS[id].price),
    }));
  const ok = (b) => !b.floor && !S.own.includes(b.id) && !clashing(b.id) && (!b.lock || SV.w > 0);
  const st = [];
  for (let n = 0; n < 3; n++) {
    const want = Math.random() < 0.4; // 40%: try a shop-exclusive Binding
    const pool = (ex) => BD.filter((b) => !!b.shop === ex && ok(b) && !st.some((s) => s.id == b.id));
    let p = pool(want);
    if (!p.length) p = pool(!want);
    if (!p.length) break;
    const b = p[RI(p.length)];
    st.push({ k: "b", id: b.id, price: shopPrice(S, (b.shop ? 20 : 12) + RI(b.shop ? 7 : 5)) });
  }
  while (st.length < 5) {
    const ids = Object.keys(ITEMS).filter((i) => !ITEMS[i].floor && !st.some((s) => s.id == i));
    if (!ids.length) break;
    let r = R(0, ids.reduce((a, i) => a + ITEMS[i].w, 0)),
      id = ids[0];
    for (const i of ids) {
      r -= ITEMS[i].w;
      if (r <= 0) {
        id = i;
        break;
      }
    }
    st.push({ k: "i", id, price: shopPrice(S, ITEMS[id].price + RI(3) - 1) });
  }
  for (let i = st.length - 1; i > 0; i--) {
    const j = RI(i + 1);
    [st[i], st[j]] = [st[j], st[i]];
  }
  return st;
}

// ---- interaction (E key)
const nearKeeper = () => D(S.x, S.y, KEEPER_POS.x, KEEPER_POS.y + 8) < 44;
export function interact() {
  if (S.mode != "play") return;
  const n = S.npc;
  if (S.r.t == "kidnap" && n && n.t == "bound" && D(S.x, S.y, n.x, n.y) < 26) return rescue(true);
  if (S.r.t == "shop" && n && n.t == "keeper" && nearKeeper()) openShop(); // talking to him opens the shop UI
}
// Buy stock item `it`. done(code) reports the outcome to the shop UI: "ok" | "poor" | "sold" | "owned" | "wasted" | "cancel" | "clash:<name>".
// A Binding with a full loadout opens the replace screen first; nothing is charged unless it really gets equipped.
export function tryBuy(it, done) {
  if (it.sold) return done("sold");
  if (S.coins < it.price) return done("poor");
  const paid = () => {
    S.coins -= it.price;
    it.sold = 1;
    sfx(900, 0.12, "square", 0.05, 400);
    done("ok");
  };
  if (it.k === "i" && S.weapons.includes(it.id) && it.id !== "kunai") return done("owned");
  if (it.k == "i") return buyItem(it.id) ? paid() : done("wasted");
  if (S.own.includes(it.id)) return done("owned");
  const c = clashing(it.id);
  if (c) return done("clash:" + BM[c].sn);
  offerBinding(BM[it.id], paid, () => done("cancel"));
}

// ---- coins
export function dropCoins(e) {
  if (difficulty(S).ammo && !e.noDrop && !e.major && e.t !== "boss" && Math.random() < 0.4)
    S.cn.push({ x: e.x, y: e.y, t: 0, ammo: true });
  const d = DROPS[e.t];
  if (!d || e.noDrop || Math.random() > d[0]) return;
  for (let i = d[1] + RI(d[2] - d[1] + 1); i > 0; i--) S.cn.push({ x: e.x + R(-8, 8), y: e.y + R(-8, 8), t: 0 });
}
export function updateCoins(s, dt) {
  for (const c of s.cn) {
    c.t += dt;
    const d = D(c.x, c.y, s.x, s.y);
    if (s.r.clr && c.t > 0.5 && d > 1) {
      const k = Math.min(1, (150 * dt) / d); // once the room is cleared, coins fly to you
      c.x += (s.x - c.x) * k;
      c.y += (s.y - c.y) * k;
    }
    if (d < 9 && c.t > 0.25) {
      c.got = 1;
      if (c.ammo) {
        s.shurikenAmmo += 10;
        toast("+10 SHURIKENS");
      } else s.coins++;
      sfx(900, 0.06, "square", 0.04, 300);
    }
  }
  s.cn = s.cn.filter((c) => !c.got);
}
