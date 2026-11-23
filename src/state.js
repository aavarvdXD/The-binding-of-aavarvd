// Shared run state. `S` is a live binding: import it anywhere, but only replace it through setS().
export let S = null;
export const setS = (v) => {
  S = v;
};
// Fresh run state for a generated floor (rs = room list). Field meanings:
// hp/mh health, iv invulnerability timer, own = owned Binding ids, dis = {id: seconds disabled by the Auditor},
// sh/shT Paper Aegis ready flag / recharge timer, sh_ player shots, es enemies, eb enemy shots, ps particles,
// pk heart pickups, fx explosions, msg toasts, shake/gl screen shake & glitch timers, won = boss beaten, ak/aa arrow-aim lock.
export const createState = (rs) => ({
  rs,
  r: rs[0],
  x: 120,
  y: 88,
  hp: 8,
  mh: 8,
  iv: 0,
  own: [],
  dis: {},
  sh: 1,
  shT: 0,
  t: 0,
  fd: 0,
  sh_: [],
  es: [],
  ps: [],
  eb: [],
  pk: [],
  fx: [],
  shake: 0,
  gl: 0,
  msg: [],
  face: 0,
  mv: 0,
  mode: "play",
  kills: 0,
  aT: 5,
  ft: 0,
  // Binding state: slow/chT Chronos (enemies slowed / seconds to next slow), thR/thT Thunder (charged / charge timer),
  // wT Watcher mark timer, rev reveal timer, asS Ascension shield seconds left, dmgRoom hurt in this room,
  // cl Reflection clones, clCd clone cooldown, lastA last attack angle, bh black holes, arc lightning arcs,
  // picks Binding choices still to make after this room (Fortune jackpot = 2).
  slow: 0,
  chT: 5,
  thR: 0,
  thT: 3,
  wT: 3,
  rev: 0,
  asS: 0,
  dmgRoom: 0,
  cl: [],
  clCd: 0,
  lastA: null,
  bh: [],
  arc: [],
  picks: 1,
  // ban = big centred banner {lines,col,t,l} (boss phase changes); tel = Auditor stamp markers {x,y,t,l,n,v,src}.
  ban: null,
  tel: [],
  // Shop system: coins = run money, items = passive items bought, resc = shopkeeper rescued (shop open),
  // cn = coin pickups in this room {x,y,t}, npc = NPC in this room {t:"bound"|"keeper",x,y}, hint = interaction prompt.
  coins: 0,
  items: [],
  resc: 0,
  cn: [],
  npc: null,
  hint: null,
  // The shopkeeper's name is rolled once per run: 1 in 2048 he is called Aavarvd (like the hero), otherwise Isaac.
  kname: Math.random() < 1 / 2048 ? "Aavarvd" : "Isaac",
  keeperDead: 0, // 1 = the bound shopkeeper was killed (the "killed him" ending after floor 3 checks this)
  met: 0, // 1 = you have talked to him already (changes the greeting)
  sui: null, // open shop UI state (shopui.js); S.mode is "shop" while it is open
  // aimA = stored aim angle (starts facing down); ak = 1 while the keyboard owns the aim, 0 once the mouse moves.
  aimA: Math.PI / 2,
  ak: 1,
});
