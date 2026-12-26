// Keyboard and mouse. K = pressed keys (lowercase names), mx/my = mouse in room coordinates, md = mouse button held.
import { S } from "./state.js";
import { OY } from "./util.js";
import { cv } from "./renderer.js";
import { pickKey, activatePrimary } from "./ui.js";
import { pauseGame, confirmRestart } from "./pause.js";
import { equip } from "./weapons.js";
import { interactFloor2 } from "./floor2.js";
import { interact } from "./shops.js";
import { shopKey, shopClick } from "./shopui.js";
export const K = {};
export let mx = 120,
  my = 88,
  md = 0;
// Clear held controls on focus loss, transitions and loading a different run.
export function clearInput() {
  for (const key of Object.keys(K)) delete K[key];
  md = 0;
}
export function initInput() {
  addEventListener("blur", pauseGame);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
  addEventListener("keydown", (e) => {
    if (S?.mode === "paused" || ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (S && !e.repeat && (e.key.toLowerCase() === "p" ||
        (e.key === "Escape" && !["shop", "pick"].includes(S.mode)))) {
      e.preventDefault();
      return pauseGame();
    }
    if (S?.mode === "play" && S.floor === 2 && /^[1-4]$/.test(e.key) && !e.repeat) equip(+e.key);
    K[e.key.toLowerCase()] = 1;
    if (S && S.mode == "shop") {
      shopKey(e); // the shop UI is open: it gets every key
      return;
    }
    if (e.key.startsWith("Arrow") || e.key == " ") e.preventDefault();
    if (S && S.mode == "pick") pickKey(e.key);
    if (e.key == "r" && S && (S.mode == "dead" || S.mode == "stairs")) confirmRestart();
    if (e.key == "Enter" && !e.repeat && e.target.tagName !== "BUTTON") activatePrimary();
    if (S && e.key.toLowerCase() == "e" && !e.repeat && !interactFloor2()) interact(); // untie the shopkeeper / buy
  });
  addEventListener("keyup", (e) => (K[e.key.toLowerCase()] = 0));
  cv.addEventListener("mousemove", (e) => {
    const r = cv.getBoundingClientRect();
    mx = ((e.clientX - r.left) * 240) / r.width;
    my = ((e.clientY - r.top) * 200) / r.height - OY;
    if (S && S.mode !== "paused") S.ak = 0;
  });
  cv.addEventListener("mousedown", (e) => {
    if (S?.mode !== "play") return;
    md = 1;
    mousemove(e);
  });
  addEventListener("mouseup", () => (md = 0));
  cv.addEventListener("click", () => {
    if (S && S.mode == "shop") shopClick();
  });
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  const mousemove = (e) => cv.dispatchEvent(new MouseEvent("mousemove", e));
}
