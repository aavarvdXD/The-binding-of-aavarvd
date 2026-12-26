"""Check the difficulty chooser and Floor II loadout rules with deterministic game steps."""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 800})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("window.requestAnimationFrame = () => 0")
    page.goto(BASE + "/?debug")
    page.locator("[data-act=start]").click()
    assert page.locator("[data-act=difficulty]").count() == 5
    page.locator("[data-level=hard]").click()
    assert page.evaluate("BOV.S.difficulty === 'hard' && BOV.S.shurikenAmmo === 100")
    page.evaluate("""async () => {
      window.M = {};
      for (const name of ['difficulty','bindings','state','ui','enemies','projectiles','shops','portable-save'])
        Object.assign(M, await import('/src/' + name + '.js'));
    }""")

    assert page.evaluate("""async () => {
      const s = BOV.S;
      s.own = ['twin'];
      s.shurikenAmmo = 2;
      M.fire(0);
      M.fire(0);
      if (s.sh_.length !== 2 || s.shurikenAmmo !== 0) return false;
      const random = Math.random;
      Math.random = () => 0;
      try { M.dropCoins(M.mk('skull', s.x, s.y)); }
      finally { Math.random = random; }
      M.updateCoins(s, 0.3);
      const loaded = await M.decodeSave(await M.encodeSave(M.snapshot(s, 'play')));
      return loaded.state.difficulty === 'hard' && loaded.state.shurikenAmmo === 10;
    }""")
    assert page.evaluate("""() => {
      const stats = [];
      for (const level of ['easy','normal','midhard','hard','hardcore']) {
        BOV.start(level);
        const s = BOV.S;
        BOV.goto('boss');
        s.es[0].sp = s.es[0].tm = 0;
        M.updateEnemies(s, 0.01);
        stats.push([s.es[0].hp, s.es[0].tm, M.shopPrice(s, 20)]);
      }
      return stats.slice(0, 4).every(([hp, time], i) => i === 0 ||
        hp > stats[i-1][0] && time < stats[i-1][1]) &&
        stats[0][2] < stats[1][2] && stats[3][2] > stats[1][2];
    }""")
    page.evaluate("""() => {
      const s = BOV.S;
      s.mode = 'dead';
      s.hp = 0;
      BOV.respawn();
      M.deadScr();
    }""")
    assert page.locator("[data-act=respawn]").count() == 0
    assert page.evaluate("BOV.S.mode === 'dead'")
    assert page.evaluate("""() => {
      BOV.start('normal');
      const s = BOV.S, random = Math.random;
      s.mode = 'dead';
      s.hp = 0;
      s.own = ['def', 'aegis', 'frost', 'blood'];
      const values = [0, 0.99, 0, 0, 0];
      Math.random = () => values.shift() ?? 0;
      try { BOV.respawn(); } finally { Math.random = random; }
      return s.own.join() === 'blood' && s.hp === 6 && s.mh === 8;
    }""")
    assert page.evaluate("""() => {
      BOV.S.won = 1;
      BOV.descend();
      const s = BOV.S;
      if (s.own.length) return false;
      for (const weapon of ['shuriken','kunai','katana','caltrop']) {
        if (M.BD.filter(b => M.bindingCategory(b.id) === weapon).length < 4) return false;
        s.weapon = weapon;
        M.pickScr();
        const ids = M.captureChoice().ids;
        if (!ids.every(id => M.bindingFits(id, weapon)) ||
            !ids.some(id => M.bindingCategory(id) === weapon)) return false;
      }
      s.own = ['def','hot','twin','glass','edge'];
      return M.has('def') && !M.has('hot') && !M.has('glass') && !M.has('edge') &&
        M.has('hot','kunai') && M.has('twin','kunai') && M.has('edge','katana');
    }""")
    assert not errors, errors
    print("PASS difficulty chooser, scaling, ammo, portable saves, respawn and weapon Binding pools")
    browser.close()

