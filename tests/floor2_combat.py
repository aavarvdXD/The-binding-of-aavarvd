"""Step individual Floor II mechanics in Chromium, independent of display frame rate."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 800})
    errors = []
    page.on("pageerror",lambda error: errors.append(str(error)))
    page.add_init_script("window.requestAnimationFrame=()=>0")
    page.goto((sys.argv[1] if len(sys.argv)>1 else "http://localhost:8000")+"/?debug")
    page.wait_for_selector("[data-act=start]")
    page.evaluate("""async()=>{
      window.M={};
      for(const name of ['rooms','game','state','bindings','enemies','encounters','distortions','weapons',
        'projectiles','renderer','portable-save','shops','floor2','ui','bosses','player'])
        Object.assign(M,await import('/src/'+name+'.js'));
      window.reset=()=>{BOV.start();BOV.S.won=1;BOV.S.resc=1;BOV.descend();
        const s=BOV.S;s.msg=[];s.ban=null;s.x=40;s.y=88;return s};
      window.enemy=(t,x,y=88)=>{const e=M.mk(t,x,y);e.sp=0;BOV.S.es.push(e);return e};
    }""")
    def check(name, body):
        result=page.evaluate("async()=>{const s=reset();"+body+"}")
        assert result, (name, errors)
        print("PASS",name)
    def screen(name):
        page.evaluate("M.draw()")
        page.screenshot(path="/tmp/bov-"+name+".png")
    check("Kunai pierces only two unique targets", """
      M.grantWeapon('kunai');const enemies=[65,95,125].map(x=>enemy('skull',x));
      M.fire(0);for(let i=0;i<40;i++)M.updateProjectiles(s,.015);
      return s.ammo===11&&enemies[0].hp===-0.5&&enemies[1].hp===-0.5&&enemies[2].hp===3""")
    check("Reclamation refunds a double hit", """
      M.grantWeapon('kunai');s.own=['quiver'];enemy('skull',65);enemy('skull',95);
      M.fire(0);for(let i=0;i<40;i++)M.updateProjectiles(s,.015);return s.ammo===12""")
    check("Empty kunai falls back to shuriken", """
      M.grantWeapon('kunai');s.ammo=1;M.fire(0);return !s.ammo&&s.weapon==='shuriken'""")
    check("Snares arms after delay and roots distinct walkers", """
      M.grantWeapon('caltrop');s.own=['snare'];const a=enemy('riftling',40);M.fire(0);
      M.updateWeapons(s,.3);if(a.hp!==7)return false;M.updateWeapons(s,.1);M.updateWeapons(s,.1);
      if(a.hp!==4||!a.root)return false;enemy('skull',40);enemy('octo',40);M.updateWeapons(s,.1);
      return s.traps.length===0""")
    check("Katana forward arc, range, cover and Edge guard", """
      M.grantWeapon('katana');s.own=['edge'];const a=enemy('riftling',58),b=enemy('riftling',30),c=enemy('riftling',75);
      M.fire(0);M.updateWeapons(s,.09);if(a.hp!==7)return false;
      M.updateWeapons(s,.02);M.updateWeapons(s,.04);
      if(a.hp!==1.5||b.hp!==7||c.hp!==7||s.iv!==.25)return false;
      M.updateWeapons(s,.25);s.r.o.add('3,5');M.fire(0);M.updateWeapons(s,.12);return a.hp===1.5""")
    check("Katana sweep follows movement and never double-hits through a save", """
      M.grantWeapon('katana');const e=enemy('riftling',76);M.fire(0);
      s.x=60;s.face=1;M.updateWeapons(s,.11);
      if(e.hp!==1.5||s.slash.x!==60||s.slash.a!==0)return false;
      const {state}=await M.decodeSave(await M.encodeSave(M.snapshot(s,'play')));
      M.setS(state);M.updateWeapons(state,.06);
      if(state.es[0].hp!==1.5)return false;
      M.updateWeapons(state,.24);return !state.slash""")
    check("Katana preview uses four matching weapon cells per direction", """
      M.grantWeapon('katana');s.x=120;s.y=88;s.msg=[];
      const draw=M.g.drawImage,cells=[];
      M.g.drawImage=function(im,...args){
        if(im.src?.endsWith('/blade.png'))cells.push(args.slice(0,4));
        return draw.call(this,im,...args)
      };
      try{
        for(const a of [Math.PI/2,-Math.PI/2,Math.PI,0]){
          M.fire(a);M.updateWeapons(s,.05);
          for(let i=0;i<4;i++){M.draw();M.updateWeapons(s,.1)}
        }
      }finally{M.g.drawImage=draw}
      M.fire(0);M.updateWeapons(s,.15);
      return cells.length===16&&cells.every(([x,y,w,h],i)=>
        x===Math.floor(i/4)*64&&y===i%4*64&&w===64&&h===64)""")
    screen("katana")
    check("Unopened chest pixels and prompts do not depend on rewards", """
      BOV.goto("treasure");s.x=80;s.y=108;s.msg=[];s.shake=0;
      const frames=new Set();
      for(const reward of ['health','coins','binding','kunai','katana','caltrop']){
        s.r.chests[0].reward=reward;M.updateFloor2(s,0);M.draw();
        frames.add(M.g.canvas.toDataURL());
      }
      return frames.size===1 && !/COINS|HEALTH|BINDING|WEAPON|KATANA/.test(s.hint.a)""")
    check("Player and shots collide with closed, opened and sealed chests", """
      BOV.goto('treasure');s.x=45;s.y=88;const c=s.r.chests[0];c.bite=false;c.reward='coins';
      const walk=()=>{for(let i=0;i<25;i++)M.mvP(2,0)};
      walk();if(s.x>=70||!M.blk(80,88,0))return false;
      M.fire(0);for(let i=0;i<15;i++)M.updateProjectiles(s,.01);
      if(s.sh_.length||!M.interactFloor2())return false;
      walk();if(s.x>=70)return false;
      s.x=125;walk();if(s.x>=150)return false;
      M.mvP(0,15);walk();return s.x>175&&s.r.chosen===0""")
    check("The bitten lid leaves no obstacle and the other chest stops the mimic", """
      BOV.goto('treasure');s.x=80;s.y=106;s.r.chests[0].bite=true;
      if(!M.interactFloor2()||M.blk(80,88,0)||!M.blk(160,88,0))return false;
      const e=s.es[0];Object.assign(e,{x:140,y:88,sp:0,tm:0});
      s.x=192;s.y=88;for(let i=0;i<20;i++)M.updateEnemies(s,.02);
      return e.x<=149&&e.x>140""")
    check("Large chest blocks until awake and allows escape if it returns underneath", """
      BOV.goto("trueTreasure");s.x=120;s.y=126;
      for(let i=0;i<25;i++)M.mvP(0,-2);
      if(s.y<100||!M.interactFloor2()||M.blk(120,82,0))return false;
      for(let i=0;i<9;i++)M.mvP(0,-2);
      if(s.y>86)return false;
      s.es=[];M.clearTreasure(s);for(let i=0;i<16;i++)M.mvP(0,-2);
      return s.y<65&&M.blk(120,82,0)""")
    check("Fault delay, friendly fire and single eruption", """
      const a=enemy('riftling',44);M.markFault(s,40,88);M.updateDistortions(s,1);
      if(a.hp!==7||s.hp!==8)return false;M.updateDistortions(s,.11);M.updateDistortions(s,.1);
      return a.hp===3&&s.hp===7""")
    check("Current bends both sides and extends player shot lifetime", """
      s.r.distortion='current';s.r.direction=-1;s.x=120;s.own=['lens'];M.fire(0);M.eshot(120,40,0);
      const l=s.sh_[0].l;M.updateDistortions(s,.2);s.msg=[];
      return s.sh_[0].vy<0&&s.eb[0].vy<0&&s.sh_[0].l>l&&s.y===88""")
    screen("current")
    check("Riftling commits a visible landing before firing", """
      const e=enemy('riftling',175);e.tm=0;M.updateEnemies(s,.01);
      if(e.action!=='blink'||e.x!==175||s.eb.length)return false;
      M.updateEnemies(s,.91);if(e.action!=='aim'||e.x!==e.target.x||s.eb.length)return false;
      M.updateEnemies(s,.66);return s.eb.length===1""")
    check("True Mimic shell, phase gates, double lunge warnings and recovery", """
      const e=enemy('trueMimic',160);M.damageEnemy(e,10);if(e.hp!==e.mhp-5.5)return false;
      M.damageEnemy(e,999);M.updateEnemies(s,.01);if(e.phase!==1||e.hp!==e.mhp*2/3||!e.inv)return false;
      const tick=n=>{for(let i=0;i<n;i++){M.updateBindings(s,.01);M.updateEnemies(s,.01)}};
      tick(234);if(e.action!=='lunge')return false;const x=e.x;tick(45);if(e.x!==x)return false;
      tick(75);if(e.action!=='lunge'||e.charges!==1)return false;tick(96);
      return e.action==='recover'&&M.damageEnemy(e,10)===10""")
    check("Final Mimic winds up each of three committed charges", """
      const e=enemy('trueMimic',160);Object.assign(e,{phase:2,action:'stalk',tm:0});
      const states=[];s.god=true;
      for(let i=0;i<400;i++){
        M.updateEnemies(s,.01);
        if(e.action!==states.at(-1))states.push(e.action);
        if(e.action==='recover')break;
      }
      return states.join()==='lunge,charge,lunge,charge,lunge,charge,recover'&&e.duration>=.46""")
    check("True Mimic decoys vanish on approach or hit", """
      const e=enemy('trueMimic',160);e.action='stalk';e.turn=2;e.tm=0;M.updateEnemies(s,.01);
      if(s.decoys.length!==4)return false;s.x=44;s.y=40;s.sh_=[{x:196,y:40}];M.updateFloor2(s,.01);
      if(s.decoys.length!==2||e.action!=='decoy')return false;
      M.updateEnemies(s,1.06);const remaining=s.decoys.length;
      M.updateEnemies(s,.73);return remaining>0&&s.eb.length===5+remaining""")
    check("Slam marks the player without hitting the source", """
      const e=enemy('trueMimic',50);e.action='stalk';e.tm=0;M.updateEnemies(s,.01);
      s.iv=0;s.hp=8;if(!s.faults.length)return false;M.updateDistortions(s,1.05);
      return e.hp===e.mhp&&s.hp===6""")
    check("Distorted shot splits only once and preserves Watcher mark", """
      const b=M.eshot(80,80,0,30,{mk:1});b.split=.05;M.updateEnemyShots(s,.06);
      return s.eb.length===2&&s.eb.every(child=>!child.split&&child.mk)""")
    check("Every rock eruption samples ten whole 54x48 frames", """
      const cells=[], draw=M.g.drawImage;
      M.markFault(s,110,105);
      const f=s.faults[0];
      M.g.drawImage=function(im,...args){
        if(im.src?.endsWith('/burst.png')) cells.push(args.slice(0,4));
        return draw.call(this,im,...args)
      };
      try {
        for(let i=0;i<10;i++){
          f.age=f.delay+(i+.5)*M.BURST_TIME/10;
          M.draw();
        }
      } finally {M.g.drawImage=draw}
      return cells.length===10&&cells.every(([x,y,w,h],i)=>x===54*i&&!y&&w===54&&h===48)""")
    check("No attack text in the arena, no lunge path graphics", """
      BOV.goto("trueTreasure");const e=enemy('trueMimic',120);
      s.r.active=true;s.r.open=false;s.x=190;s.y=125;
      Object.assign(e,{aim:0,duration:1,tm:.35});
      const text=M.g.fillText,draw=M.g.drawImage,labels=[],images=[];
      M.g.fillText=function(label,x,y,...args){
        if(y>24)labels.push(label);
        return text.call(this,label,x,y,...args)
      };
      M.g.drawImage=function(im,...args){
        if(im.src?.includes('/floor2/'))images.push(im.src);
        return draw.call(this,im,...args)
      };
      try{
        for(const action of ['lunge','charge','recover','shot','slam','ring','enrage']){
          e.action=action;M.draw();
        }
      }finally{M.g.fillText=text;M.g.drawImage=draw}
      e.action='lunge';
      return !labels.length&&images.length===7&&images.every(p=>p.endsWith('/bigChest.png'))""")
    screen("windup")
    check("Late Mimic impacts keep distinct centres even against a stationary player", """
      BOV.goto('trueTreasure');s.r.active=true;s.r.open=false;
      const e=enemy('trueMimic',120,52);s.x=120;s.y=88;
      Object.assign(e,{phase:2,action:'stalk',turn:3,tm:0});M.updateEnemies(s,.01);
      return s.faults.length===3&&s.faults.every((a,i)=>s.faults.every((b,j)=>
        i===j||Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius))""")
    page.evaluate("M.updateDistortions(BOV.S,.62)")
    screen("slam")
    page.evaluate("BOV.S.x=170;BOV.S.y=140;M.updateDistortions(BOV.S,.41);BOV.S.shake=0")
    screen("eruption")
    check("Cartographer patrol and compass volley persist across save/load", """
      BOV.goto('boss');const e=s.es[0];s.x=44;s.y=136;
      Object.assign(e,{sp:0,hp:65,phase:2,action:'stalk',turn:3,tm:.15,duration:.55});
      for(let i=0;i<16;i++)M.updateEnemies(s,.01);
      if(e.action!=='ring'||e.waypoint!==0||s.eb.length)return false;
      const {state}=await M.decodeSave(await M.encodeSave(M.snapshot(s,'play')));
      M.setS(state);const boss=state.es[0];M.updateEnemies(state,boss.tm+.01);
      if(boss.action!=='ring'||!boss.follow||state.eb.length!==16)return false;
      M.updateEnemyShots(state,.4);M.updateEnemies(state,boss.tm+.01);
      M.updateEnemies(state,.1);
      return boss.y>e.y&&boss.action==='recover'&&state.eb.length===24&&
        state.eb.filter(b=>b.energy).length===16""")
    screen("compass")
    check("Cartographer tracks a new direction between three final-phase volleys", """
      const e=enemy("cartographer",120,88);s.x=25;s.y=88;
      Object.assign(e,{phase:2,action:'stalk',tm:0});M.updateEnemies(s,.01);
      M.updateEnemies(s,.53);if(e.follow!==1||s.eb.length!==10)return false;
      s.x=215;M.updateEnemies(s,.43);
      if(e.follow!==2||s.eb.length!==13||s.eb.at(-2).vx<0)return false;
      M.updateEnemies(s,.43);return e.action==='recover'&&s.eb.length===16""")
    check("Cartographer crosses and ordinary faults use the same stamp radius", """
      const e=enemy('cartographer',120,48);s.x=120;s.y=88;
      Object.assign(e,{phase:2,action:'stalk',turn:2,tm:0});M.updateEnemies(s,.01);
      return s.faults.length===9&&s.faults.every(f=>f.radius===14&&f.hostile)&&
        new Set(s.faults.map(f=>f.delay)).size===3""")
    check("Shopkeeper death persists and prevents a second rescue", """
      BOV.start();Object.assign(BOV.S,{keeperDead:1,won:1});BOV.descend();BOV.goto('shop');
      return !BOV.S.npc&&!BOV.S.rs.some(r=>r.t==='kidnap')&&BOV.S.keeperDead""")
    check("Respawn revisits a cleared fight without a second reward", """
      const room=s.rs.find((r,i)=>r.t==='fight'&&i%2===1);room.clr=room.vis=true;
      s.mode='dead';M.respawn();M.enter(room,null);if(!s.es.length)return false;
      s.es=[];M.checkRoomClear(s);return room.clr&&s.mode==='play'""")
    check("Auditor phase backup survives a saved warning", """
      BOV.start();BOV.goto('boss');const a=BOV.S,e=a.es[0];e.sp=0;e.hp=130;M.updateEnemies(a,.01);
      const {state}=await M.decodeSave(await M.encodeSave(M.snapshot(a,'play')));M.setS(state);
      M.updateEnemies(state,2.75);return state.es.filter(e=>e.t==='skull').length===2""")
    check("Malformed graph, HP, version, identity and item data rejected", """
      for(const mutate of [d=>d.version++,d=>d.run.rs[0].nb=[100,100,100,100],d=>d.run.hp=1000,
          d=>d.run.own=['fake'],d=>d.run.items=['fake'],d=>d.run.weapon='fake',d=>d.run.rs[1].o=['999,4']]){
        const d=structuredClone(M.snapshot(s,'play'));mutate(d);try{M.validateSave(d);return false}catch{}
      }return true""")
    assert not errors,errors
    browser.close()
