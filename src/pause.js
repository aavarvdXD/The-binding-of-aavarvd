// A modal pause retains the actual overlay nodes, including in-progress shop and reward screens.
import { S, setS } from "./state.js";
import { clearInput } from "./input.js";
import { pauseAudio, resumeAudio, stopMusic } from "./audio.js";
import { snapshot, encodeSave, decodeSave } from "./portable-save.js";
import { hideOverlay, showTitle, showDifficulty, restoreChoice, deadScr, stairScr } from "./ui.js";

const overlay = () => document.getElementById("ov");
let previous, code = "", busy = false;

// Only fixed UI strings enter the markup. Save text and errors use DOM properties.
function page(html) {
  const ov = overlay();
  ov.innerHTML = html + '<p id="status" role="status"></p>';
  ov.style.display = "flex";
  ov.querySelector("button")?.focus();
}
function status(text) {
  document.getElementById("status").textContent = text;
}
function menu() {
  const help = S.floor === 2 ? "1 Shuriken &middot; 2 Kunai &middot; 3 Caltrop &middot; 4 Katana" : "";
  page('<h1>PAUSED</h1><p>' + (S.floor === 2 ? "II &mdash; The Distortion" : "I &mdash; The Familiar") +
    '</p><div class="row"><button data-act="pause-continue">CONTINUE</button><button data-act="pause-restart">RESTART</button>' +
    '<button data-act="pause-save">SAVE</button><button data-act="pause-load">LOAD</button></div>' +
    '<p>WASD move &middot; Arrows fire &middot; E interact &middot; P pause<br>' + help + '</p>');
}

// Tab focus never resumes simulation without an explicit Continue.
export function pauseGame() {
  clearInput();
  if (!S || S.mode === "paused") return;
  previous = { mode: S.mode, nodes: [...overlay().childNodes], display: overlay().style.display };
  S.mode = "paused";
  pauseAudio();
  menu();
}
function resume() {
  clearInput();
  S.mode = previous.mode;
  overlay().replaceChildren(...previous.nodes);
  overlay().style.display = previous.display;
  resumeAudio(!!S.sui);
  previous = null;
}
export function confirmRestart() {
  pauseGame();
  page('<h1>START OVER?</h1><p>Unsaved progress will be lost.</p><div class="row">' +
    '<button data-act="pause-back">CANCEL</button><button data-act="pause-confirm">RESTART RUN</button></div>');
}

async function savePage() {
  busy = true;
  status("Preparing save...");
  try {
    code = await encodeSave(snapshot(S, previous.mode));
    page('<h1>SAVE RUN</h1><p>Keep the file or copy the code to load this run later.</p>' +
      '<textarea id="save-code" aria-label="Save code" readonly></textarea><div class="row">' +
      '<button data-act="pause-download">DOWNLOAD FILE</button><button data-act="pause-copy">COPY CODE</button>' +
      '<button data-act="pause-back">BACK</button></div>');
    document.getElementById("save-code").value = code;
  } catch (err) { status("Save failed. " + err.message); }
  finally { busy = false; }
}

function loadPage() {
  pauseGame();
  page('<h1>LOAD RUN</h1><p>Choose a save file or paste a code. Loading replaces the current run.</p>' +
    '<input id="save-file" type="file" accept=".bovsave,text/plain" aria-label="Save file">' +
    '<textarea id="save-code" spellcheck="false" placeholder="Paste save code" aria-label="Save code"></textarea>' +
    '<div class="row"><button data-act="pause-import">LOAD RUN</button><button data-act="pause-back">BACK</button></div>');
}

// Validate before replacing the live state. Rebuild modal views before pausing again.
async function loadRun() {
  busy = true;
  try {
    const file = document.getElementById("save-file").files[0];
    if (file && file.size > 3_000_000) throw new Error("Save file is too large.");
    const loaded = await decodeSave(file ? await file.text() : document.getElementById("save-code").value);
    setS(loaded.state);
    hideOverlay();
    if (S.mode === "pick") restoreChoice(loaded.choice);
    if (S.mode === "dead") { S.deathDelay = 0; deadScr(); }
    if (S.mode === "stairs") stairScr();
    pauseGame();
    status("Run restored. Choose Continue when ready.");
  } catch (err) { status(err.message); }
  finally { busy = false; }
}

function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
  a.download = "binding-floor-" + S.floor + ".bovsave";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copy() {
  document.getElementById("save-code").select();
  try { await navigator.clipboard.writeText(code); status("Code copied."); }
  catch { status("Code selected. Press Ctrl+C or Cmd+C."); }
}

// The existing delegated overlay handler owns all buttons.
export function pauseAction(action) {
  if (!action.startsWith("pause-")) return false;
  if (busy) return true;
  switch (action) {
    case "pause-continue": resume(); break;
    case "pause-restart": confirmRestart(); break;
    case "pause-confirm": previous = null; setS(null); stopMusic(); showDifficulty(); break;
    case "pause-back": S ? menu() : showTitle(); break;
    case "pause-load": loadPage(); break;
    case "pause-import": void loadRun(); break;
    case "pause-save": void savePage(); break;
    case "pause-download": download(); break;
    case "pause-copy": void copy(); break;
  }
  return true;
}
