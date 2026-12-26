// Sprite manifest and loader. Every image is a real file under assets/ (paths are relative to index.html,
// so they work from a GitHub Pages sub-path or custom domain).
// Keys are the short names used by renderer/ui code. i0..i24 are the Binding icons, in BD order (see bindings.js).
const floorSprites = [
  "kunai", "caltrop", "katana", "mapGuide", "riftling", "bigChest", "cartographer",
  "cartHit", "cartCast", "drift", "burst", "blade", "attack", "gem", "i21", "i22", "i23", "i24",
];
export const A = {
  ...Object.fromEntries(floorSprites.map((key) => [key, "assets/floor2/" + key + ".png"])),
  dz: "assets/tiles/pixel_dungeon_tileset.png",
  pl: "assets/sprites/player_ninja_dark.png",
  skull: "assets/sprites/enemy_skull.png",
  octo: "assets/sprites/enemy_red_octopus.png",
  spirit: "assets/sprites/enemy_spirit.png",
  chest: "assets/sprites/enemy_mimic_chest.png",
  keeper: "assets/sprites/npc_old_man.png",
  bound: "assets/sprites/npc_old_man_bound.png", // 64x16: the shopkeeper tied up (down, up, left, right)
  skel: "assets/sprites/enemy_skeleton.png",
  elem: "assets/tiles/ninja_element_tileset.png", // furniture for the shop interior (shopview.js)
  // shop UI (wood theme + dialog art from the Ninja Adventure pack), drawn by shopui.js
  uiPanel: "assets/ui/wood_panel.png",
  uiList: "assets/ui/wood_list_bg.png",
  uiFocus: "assets/ui/wood_focus.png",
  uiBtn: "assets/ui/wood_button.png",
  uiBtnHover: "assets/ui/wood_button_hover.png",
  uiBtnOff: "assets/ui/wood_button_disabled.png",
  uiCell: "assets/ui/wood_cell.png",
  uiDialog: "assets/ui/dialog_box_faceset.png",
  uiYes: "assets/ui/btn_yes.png",
  uiNo: "assets/ui/btn_no.png",
  uiBubble: "assets/ui/dialog_bubbles.png",
  uiArrow: "assets/ui/arrow_down.png",
  faceKeeper: "assets/ui/face_old_man.png",
  boss: "assets/sprites/boss_demon_cyclop_idle.png",
  bosshit: "assets/sprites/boss_demon_cyclop_hit.png",
  dun: "assets/tiles/ninja_dungeon_tileset.png",
  floor: "assets/tiles/ninja_floor_tileset.png",
  shur: "assets/sprites/projectile_shuriken.png",
  fire: "assets/sprites/projectile_fireball.png",
  energy: "assets/sprites/projectile_energy_ball.png",
  expl: "assets/sprites/fx_explosion.png",
  heart: "assets/icons/heart.png",
  i0: "assets/icons/binding_glass_engine.png",
  i1: "assets/icons/binding_echo_knot.png",
  i2: "assets/icons/binding_wrong_gravity.png",
  i3: "assets/icons/binding_twin_fracture.png",
  i4: "assets/icons/binding_hot_wire.png",
  i5: "assets/icons/binding_heavy_round.png",
  i6: "assets/icons/binding_pinball_law.png",
  i7: "assets/icons/binding_paper_aegis.png",
  i8: "assets/icons/binding_red_tithe.png",
  i9: "assets/icons/binding_bug_report.png",
  i10: "assets/icons/binding_chronos.png",
  i11: "assets/icons/binding_blood.png",
  i12: "assets/icons/binding_thunder.png",
  i13: "assets/icons/binding_reflection.png",
  i14: "assets/icons/binding_decay.png",
  i15: "assets/icons/binding_fortune.png",
  i16: "assets/icons/binding_frost.png",
  i17: "assets/icons/binding_void.png",
  i18: "assets/icons/binding_ascension.png",
  i19: "assets/icons/binding_watcher.png",
  i20: "assets/icons/binding_defense.png",
};
export const FT = [176, 192]; // floor tile coordinates inside ninja_floor_tileset.png
export const IM = {};
export function loadAssets() {
  const keys = Object.keys(A);
  const total = keys.length;
  let loaded = 0;
  const pb = document.getElementById("pb");
  const update = () => {
    loaded++;
    if (pb) pb.style.width = (loaded / total) * 100 + "%";
  };
  // The pack's pixel font, used for all shopkeeper dialogue and shop UI text (ctx.font = '8px NormalFont').
  const font = new FontFace("NormalFont", "url(assets/fonts/NormalFont.ttf)").load().then((f) => document.fonts.add(f));
  return Promise.all([
    font,
    ...keys.map(
      (k) =>
        new Promise((res, rej) => {
          const i = new Image();
          i.onload = () => {
            update();
            res();
          };
          i.onerror = () => rej(new Error("Failed to load asset: " + A[k]));
          i.src = A[k];
          IM[k] = i;
        }),
    ),
  ]);
}
