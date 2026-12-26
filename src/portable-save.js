// Portable run v1. The key is shipped with the game, so this is local privacy,
// not an anti-cheat mechanism. Use a fresh AES-GCM nonce on every export.
import { DIFFICULTIES, difficulty } from "./difficulty.js";
import { BM, MAX_BINDINGS } from "./bindings.js";
import { ITEMS } from "./items.js";
import { WEAPONS } from "./weapons.js";
import { DR } from "./util.js";
import { captureChoice } from "./ui.js";

const PREFIX = "BOV2.1.", MAX_BYTES = 2_000_000;
const bad = () => { throw new Error("Invalid or damaged save. Your run is unchanged."); };
const encoder = new TextEncoder();

async function key() {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode("The Binding Below / portable save / v1"));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// Bound both compressed and expanded input before parsing.
async function transform(bytes, compress) {
  const codec = compress ? new CompressionStream("gzip") : new DecompressionStream("gzip");
  const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader();
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) { await reader.cancel(); bad(); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

// Encode graph links as indices. The cached canvases and shop callbacks are ephemeral.
export function snapshot(s, mode) {
  const { r, rs, sui, god, ...run } = s;
  const choice = mode === "pick" ? captureChoice() : null;
  run.mode = mode === "shop" || (mode === "pick" && !choice) ? "play" : mode;
  run.room = rs.indexOf(r);
  run.rs = rs.map(({ cv, nb, o, ...room }) => ({
    ...room, nb: nb.map((n) => n ? rs.indexOf(n) : null), o: [...o],
  }));
  run.tel = s.tel.map(({ src, ...mark }) => ({ ...mark, srcId: src?.id ?? null }));
  return { version: 1, run, choice };
}

export async function encodeSave(data) {
  const raw = encoder.encode(JSON.stringify(data));
  if (raw.length > MAX_BYTES) bad();
  const compressed = await transform(raw, true);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), compressed);
  const bytes = new Uint8Array(12 + encrypted.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(encrypted), 12);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return PREFIX + btoa(binary);
}

export async function decodeSave(text) {
  if (typeof text !== "string" || text.length > 3_000_000) bad();
  const code = text.trim();
  if (!code.startsWith(PREFIX)) throw new Error("Unsupported save format or version.");
  try {
    const bytes = Uint8Array.from(atob(code.slice(PREFIX.length)), (ch) => ch.charCodeAt(0));
    const compressed = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) },
      await key(), bytes.slice(12));
    return validateSave(JSON.parse(new TextDecoder().decode(await transform(compressed, false))));
  } catch { bad(); }
}

const number = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
const list = (v, limit = 1000) => Array.isArray(v) && v.length <= limit;
const point = (p) => p && number(p.x, -300, 500) && number(p.y, -300, 500);
const tile = (k) => typeof k === "string" && /^(?:[1-9]|1[0-3]),[1-9]$/.test(k);
const flag = (v) => [true, false, 0, 1].includes(v);
const actions = ["awaken", "stalk", "aim", "blink", "shot", "decoy", "lunge", "charge",
  "slam", "recover", "redraw", "ring", "enrage"];
const types = ["start", "fight", "boss", "shop", "kidnap", "treasure", "trueTreasure"];
const monsters = ["skull", "octo", "spirit", "skel", "mimic", "boss", "riftling", "cartographer", "trueMimic"];

// Reject malformed nested records before handing them to combat or the DOM.
function checkTree(value, depth = 0) {
  if (depth > 20 || typeof value === "string" && value.length > 1000) bad();
  if (typeof value === "number" && !number(value, -1e7, 1e7)) bad();
  if (value && typeof value === "object") for (const k of Object.keys(value)) {
    if (["__proto__", "constructor", "prototype"].includes(k)) bad();
    checkTree(value[k], depth + 1);
  }
}

function restoreGraph(s) {
  const rooms = s.rs;
  if (!list(rooms, 12) || rooms.length !== 12 || rooms[0]?.t !== "start" ||
      !Number.isInteger(s.room) || !rooms[s.room]) bad();
  for (const type of ["start", "boss", "shop"]) if (rooms.filter((r) => r.t === type).length !== 1) bad();
  const coords = new Set();
  rooms.forEach((r, i) => {
    if (r.floor !== s.floor || !types.includes(r.t) || !Number.isInteger(r.x) || !Number.isInteger(r.y) ||
        !number(r.dp, 0, 12) || !list(r.nb, 4) || r.nb.length !== 4 || !list(r.o, 135) ||
        !r.o.every(tile) || !flag(r.open) || !flag(r.clr) || !flag(r.vis) || "cv" in r) bad();
    coords.add(r.x + "," + r.y);
    r.nb.forEach((j, k) => {
      if (j === null) return;
      const n = rooms[j];
      if (!Number.isInteger(j) || !n || n.nb[k ^ 1] !== i ||
          n.x !== r.x + DR[k].dx || n.y !== r.y + DR[k].dy) bad();
    });
    if (s.floor === 1 && ["treasure", "trueTreasure"].includes(r.t)) bad();
    if (r.openedAt != null && !number(r.openedAt, 0, s.t)) bad();
    if (r.t === "treasure" && (Boolean(r.clr) !== (r.chosen !== null && !r.active))) bad();
    if (r.t === "trueTreasure" && (Boolean(r.clr) !== !!r.trueMimicDefeated || (r.clr && r.active))) bad();
    if (r.stock && (!list(r.stock, 5) || r.stock.some((it) => !number(it.price, 0, 100) ||
        !(it.k === "i" ? Object.hasOwn(ITEMS, it.id) : it.k === "b" && Object.hasOwn(BM, it.id))))) bad();
    if (r.t === "treasure" && (!list(r.chests, 2) || r.chests.length !== 2 ||
        ![0, 1, null].includes(r.chosen) || (r.active && r.chosen === null) ||
        r.chests.some((c) => !point(c) || !["coins", "health", "binding", ...WEAPONS.slice(1)].includes(c.reward)))) bad();
    if (r.distortion && (!["current", "fault"].includes(r.distortion) || ![-1, 1].includes(r.direction))) bad();
  });
  const reached = new Set([0]);
  for (const i of reached) for (const j of rooms[i].nb) if (j !== null) reached.add(j);
  if (coords.size !== rooms.length || reached.size !== rooms.length) bad();
  for (const r of rooms) {
    r.nb = r.nb.map((j) => j === null ? undefined : rooms[j]);
    r.o = new Set(r.o);
  }
  s.r = rooms[s.room];
  delete s.room;
}

export function validateSave(data) {
  checkTree(data);
  const s = data?.run, c = data?.choice;
  if (data?.version !== 1 || !s || ![1, 2].includes(s.floor) ||
      !["play", "dead", "stairs", "pick", "clr"].includes(s.mode) ||
      !Number.isInteger(s.kills) || !number(s.kills, 0, 1e7) || !["Isaac", "Aavarvd"].includes(s.kname) ||
      !number(s.respawns, 0, 1e6) || !number(s.enemySeq, 0, 1e7) ||
      !number(s.rewardDelay, -1, 1) || !number(s.deathDelay, -1, 1) ||
      !flag(s.resc) || !flag(s.keeperDead) || (s.resc && s.keeperDead) ||
      !number(s.hp, 0, s.mh) || !number(s.mh, 1, 40) || !number(s.coins, 0, 1e6) ||
      !number(s.x, 0, 240) || !number(s.y, 0, 176) || !number(s.t, 0, 1e7) ||
      !number(s.ammo, 0, 36) || !Number.isInteger(s.ammo) || !flag(s.mapGuide) ||
      !list(s.own, MAX_BINDINGS) || !s.own.every((id) => Object.hasOwn(BM, id) && (!BM[id].floor || BM[id].floor === s.floor)) ||
      new Set(s.own).size !== s.own.length || (s.own.includes("glass") && s.own.includes("twin")) ||
      !list(s.items, 100) || !s.items.every((id) => Object.hasOwn(ITEMS, id) && ITEMS[id].kind === "passive") ||
      !list(s.weapons, 4) || !s.weapons.includes("shuriken") || !s.weapons.includes(s.weapon) ||
      !s.weapons.every((id) => WEAPONS.includes(id)) || !s.dis || typeof s.dis !== "object") bad();
  if (s.floor === 1 && (s.mapGuide || s.weapons.length !== 1)) bad();
  if (s.weapon === "kunai" && !s.ammo) bad();
  if (s.hint && (typeof s.hint.a !== "string" || typeof s.hint.b !== "string")) bad();
  if (s.npc && (!point(s.npc) || !["bound", "keeper"].includes(s.npc.t))) bad();
  // Previous v1 swings applied damage immediately. Drop the old visual tail.
  if (s.slash && s.slash.duration == null && point(s.slash) && number(s.slash.age, 0, 0.18)) s.slash = null;
  if (s.slash) {
    const a = s.slash;
    if (s.floor !== 2 || !s.weapons.includes("katana") || !point(a) ||
        !number(a.duration, 0.25, 0.4) || !number(a.age, 0, a.duration) ||
        !number(a.a, -Math.PI * 2, Math.PI * 2) || !number(a.dmg, 0, 1e6) ||
        !a.melee || !list(a.hits, 100) || !a.hits.every(Number.isInteger)) bad();
  }
  s.difficulty ??= "normal";
  s.shurikenAmmo ??= 0;
  if (!Object.hasOwn(DIFFICULTIES, s.difficulty) || !Number.isInteger(s.shurikenAmmo) ||
      !number(s.shurikenAmmo, 0, 1e6) || (!difficulty(s).ammo && s.shurikenAmmo)) bad();
  restoreGraph(s);
  for (const k of ["es", "eb", "sh_", "ps", "pk", "fx", "bh", "cl", "cn", "faults", "traps", "decoys", "tel"])
    if (!list(s[k], 5000) || !s[k].every(point)) bad();
  if (!list(s.arc) || !s.arc.every((a) => list(a.pts) && a.pts.every(point)) ||
      !list(s.msg) || s.msg.some((m) => typeof m.t !== "string") || !list(s.notices) ||
      s.notices.some((m) => !number(m.t, 0, 5) || typeof m.text !== "string") ||
      (s.ban && (!list(s.ban.lines, 3) || !s.ban.lines.every((line) => typeof line === "string"))) || s.traps.some((t) => !list(t.hits, 3))) bad();
  for (const e of s.es) {
    if (!monsters.includes(e.t) || !number(e.hp, -1e6, 1e5) || !number(e.mhp, 1, 1e5) ||
        !number(e.tm, -100, 100) || !number(e.r, 1, 30) ||
        !!e.major !== ["cartographer", "trueMimic"].includes(e.t) ||
        (e.action && !actions.includes(e.action)) ||
        (e.follow != null && ![0, 1, 2].includes(e.follow)) ||
        (e.waypoint != null && (!Number.isInteger(e.waypoint) || !number(e.waypoint, 0, 7))) ||
        (e.major && ![0, 1, 2].includes(e.phase)) ||
        (["blink", "decoy"].includes(e.action) && !point(e.target)) ||
        (e.action === "redraw" && (!list(e.layout, 12) || !e.layout.every(tile)))) bad();
    if (e.q && (!list(e.q, 30) || e.q.some((q) => !["fan", "curtain", "backup", "ring"].includes(q.kind) ||
        !list(q.args, 3) || !q.args.every((n) => number(n, 0, 200))))) bad();
  }
  for (const b of s.sh_) if (!list(b.h, 45) || (b.ec && !list(b.path, 45)) ||
      (b.weapon === "kunai" && !list(b.hits, 2))) bad();
  if (s.mode === "pick" && (!c || !list(c.ids, 3) || !c.ids.length ||
      !c.ids.every((id) => Object.hasOwn(BM, id) && (!BM[id].shop || (s.floor === 2 && id === "pin")) && !s.own.includes(id) && (!BM[id].floor || s.floor === 2)) || (c.pending && !c.ids.includes(c.pending)))) bad();
  for (const m of s.tel) m.src = s.es.find((e) => e.id === m.srcId);
  s.sui = null;
  delete s.god;
  return { state: s, choice: c };
}
