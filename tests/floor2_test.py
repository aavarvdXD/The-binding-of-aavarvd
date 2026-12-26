"""Run with the game served locally. Uses live controls plus deterministic combat steps."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
from playwright.sync_api import sync_playwright

url = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000") + "/?debug"
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 800})
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    ev = page.evaluate
    key = page.keyboard.press
    def click(action):
        page.locator(f'[data-act="{action}"]').first.click()
    def check(js, name):
        assert ev(js), (name, errors)
        print("PASS", name)
    def screen(name):
        page.wait_for_timeout(80)
        page.screenshot(path="/tmp/bov-" + name + ".png")
    click("start")
    page.locator("[data-level=normal]").click()
    ev("""async()=>{window.M={};for(const name of ['rooms','bindings','projectiles','weapons','enemies',
      'floor2','distortions','encounters','portable-save','renderer','ui','player','shops','bosses'])
      Object.assign(M,await import('/src/'+name+'.js'))}""")
    check("""()=>{for(let i=0;i<100;i++){
      const rooms=M.gen(2,{resc:i%2}), count=t=>rooms.filter(r=>r.t===t).length;
      if(rooms.length!==12||count('shop')!==1||count('kidnap')!==1-i%2||
        count('treasure')!==2||count('trueTreasure')!==1||!rooms.some(r=>r.distortion==='fault')||
        !rooms.some(r=>r.distortion==='current')||rooms[0].nb.some(r=>r?.t==='boss'))return false;
      }return true}""", "100 layouts, treasury counts, rescue continuity, both Distortions")
    ev("Object.assign(BOV.S,{resc:1,hp:5,own:['frost'],items:['swift'],coins:40,won:1,y:56})")
    click("descend")
    check("BOV.S.floor===2 && BOV.S.hp===5 && BOV.S.own.length===0 && BOV.S.items[0]==='swift' && !BOV.S.mapGuide", "stairs carry gear and health but clear Bindings")
    ev("BOV.S.ban=null; BOV.S.msg=[]")
    screen("spawn")
    check("""()=>{const s=BOV.S;M.draw();const pixels=()=>M.g.getImageData(190,1,48,21).data;
      const a=pixels(), vis=s.rs.map(r=>r.vis).join();s.mapGuide=true;M.draw();const b=pixels();s.mapGuide=false;
      return a.some((v,i)=>v!==b[i])&&s.rs.map(r=>r.vis).join()===vis}""", "map ownership independent of discovery")
    ev("""()=>{const s=BOV.S,r=s.rs.find(r=>r.nb.some(n=>n?.t==='boss'));
      if(r.t==='fight')r.clr=true;
      M.enter(r,null);const i=r.nb.findIndex(n=>n?.t==='boss');
      s.x=i<2?120:i===2?20:220;s.y=i===0?20:i===1?156:88}""")
    page.wait_for_function("BOV.S.hint?.a.includes('BOSS')")
    screen("warning")
    check("""()=>{const s=BOV.S;s.mapGuide=true;M.updateFloor2(s,0);
      const warned=s.hint?.a.includes('BOSS');s.mapGuide=false;return warned}""",
      "boss gate still warns with the Map Guide")
    key("e")
    check("BOV.S.es[0].t==='cartographer'", "deliberate boss entry without guide")
    ev("""()=>{const s=BOV.S,e=s.es[0];s.god=true;e.sp=0;e.hp=e.mhp*0.6;s.x=72;s.y=56}""")
    page.wait_for_function("BOV.S.es[0].action==='redraw'")
    check("BOV.S.r.o.size===0", "redraw warning precedes cover")
    page.wait_for_timeout(1300)
    screen("redraw")
    page.wait_for_function("BOV.S.r.o.size>0")
    check("!BOV.S.r.o.has('4,3') && ![...BOV.S.r.o].some(k=>k.startsWith('7,')||k.endsWith(',5'))", "safe player space and door lanes")
    ev("BOV.goto('shop');BOV.S.x=120;BOV.S.y=90;BOV.S.god=false")
    key("e")
    for _ in range(10):
        if ev("BOV.S.sui?.st==='menu'"): break
        key("e")
    key("Enter")
    check("BOV.S.sui.st==='buy'", "original shop menu opens")
    page.mouse.move(10, 10)
    page.wait_for_timeout(80)
    for _ in range(5):
        if ev("BOV.S.sui.sel===0"): break
        key("ArrowUp")
    check("BOV.S.r.stock[BOV.S.sui.sel].id==='map'", "Map Guide selected")
    screen("shop")
    key("Enter");key("Enter")
    check("BOV.S.mapGuide && BOV.S.coins===32", "Map Guide purchase costs eight coins")
    key("p");click("pause-continue")
    check("BOV.S.mode==='shop'", "pause preserves shop dialogue")
    ev("""()=>{const s=BOV.S;s.mode='play';s.sui=null;BOV.goto('treasure');
      s.x=80;s.y=110;s.r.chests[0].bite=false;s.r.chests[0].reward='kunai';s.r.chests[1].reward='health';s.msg=[]}""")
    screen("treasure")
    key("e")
    ev("BOV.goto('start');BOV.goto('treasure');BOV.S.x=160;BOV.S.y=90")
    key("e")
    check("BOV.S.r.chosen===0 && BOV.S.ammo===12 && BOV.S.weapon==='kunai'", "one chest, persistent choice, equipped weapon")
    ev("BOV.goto('trueTreasure');BOV.S.x=120;BOV.S.y=107;BOV.S.msg=[]")
    screen("chest")
    key("e")
    ev("BOV.S.x=190;BOV.S.y=135")
    page.wait_for_function("BOV.S.es[0]?.action==='lunge'")
    screen("lunge")
    key("Escape")
    before = ev("[BOV.S.t,BOV.S.es[0].tm,BOV.S.es[0].aim]")
    click("pause-save")
    page.wait_for_selector("#save-code")
    code = page.input_value("#save-code")
    assert code.startswith("BOV2.1.")
    with page.expect_download() as download: click("pause-download")
    path = Path(tmp) / "run.bovsave"
    download.value.save_as(path)
    assert path.read_text() == code
    click("pause-back");click("pause-load")
    page.fill("#save-code", code[:-8] + "AAAAAAAA");click("pause-import")
    page.wait_for_function("document.querySelector('#status').textContent.includes('Invalid')")
    assert ev("[BOV.S.t,BOV.S.es[0].tm,BOV.S.es[0].aim]") == before
    page.set_input_files("#save-file", path)
    click("pause-import")
    page.wait_for_selector("[data-act=pause-continue]")
    assert ev("[BOV.S.t,BOV.S.es[0].tm,BOV.S.es[0].aim]") == before
    check("BOV.S.mode==='paused' && BOV.S.r.o instanceof Set && BOV.S.r.nb.some(n=>n?.nb.includes(BOV.S.r))", "file round-trip preserves suspended attack, graph and collision")
    click("pause-continue")
    ev("BOV.killAll()")
    page.wait_for_function("BOV.S.r.trueMimicDefeated")
    ev("BOV.goto('start');BOV.goto('trueTreasure')")
    check("BOV.S.r.clr && !BOV.S.es.length && !BOV.S.eb.length && BOV.S.coins>=47", "True Mimic reward and cleared room persist")
    ev("window.dispatchEvent(new Event('blur'))")
    click("pause-restart");click("pause-back")
    check("BOV.S.floor===2 && BOV.S.mode==='paused'", "blur pauses, cancel preserves run")
    click("pause-continue")
    layout = ev("BOV.S.rs.map(r=>[r.x,r.y,r.t])")
    ev("BOV.S.iv=0;BOV.S.hp=1;M.hurt(2,0)")
    click("respawn")
    assert ev("BOV.S.rs.map(r=>[r.x,r.y,r.t])") == layout
    check("BOV.S.r.t==='start' && BOV.S.own.length===0 && BOV.S.hp===8", "respawn keeps layout and loadout")
    ev("M.pickScr()")
    choices = page.locator(".card b").all_text_contents()
    key("p");click("pause-save")
    page.wait_for_selector("#save-code")
    code = page.input_value("#save-code")
    page.reload()
    click("pause-load")
    page.fill("#save-code", code)
    click("pause-import");click("pause-continue")
    assert page.locator(".card b").all_text_contents() == choices
    key("1")
    check("BOV.S.own.length===1 && BOV.S.mode==='play'", "title load restores exact reward choices")
    ev("BOV.goto('boss'); BOV.killAll()")
    page.wait_for_function("BOV.S.won===1")
    ev("BOV.goto('start'); BOV.S.x=120; BOV.S.y=56")
    page.wait_for_selector("[data-act=stay]")
    assert "FLOOR II CLEARED" in page.locator("#ov").inner_text()
    click("stay")
    check("BOV.S.floor===2 && BOV.S.mode==='play' && BOV.S.won", "Cartographer victory, stairs and exploration")
    assert not errors, errors
    browser.close()
