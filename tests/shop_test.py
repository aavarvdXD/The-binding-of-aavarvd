"""Shop system checks (v104). Serve the project root (python3 -m http.server 8000), then: python3 tests/shop_test.py http://localhost:8000"""
import sys
from playwright.sync_api import sync_playwright
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8000'
res=[];errs=[]
def check(c,m):c=bool(c);res.append(c);print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':960,'height':800})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BASE+'/index.html?debug');pg.wait_for_timeout(1500);pg.click('text=/ENTER THE/');pg.click('[data-level=normal]');pg.wait_for_timeout(300)
    pg.evaluate("async()=>{window.M={};for(const x of ['bindings','enemies','shops','shopui','items','rooms','ui','state','projectiles'])Object.assign(M,await import('/src/'+x+'.js'))}")
    E=pg.evaluate
    def fresh():E("()=>{BOV.start();BOV.S.iv=99999}");pg.wait_for_timeout(100)
    def go(t,x=120,y=140):E("([t,x,y])=>{BOV.goto(t);const S=BOV.S;S.x=x;S.y=y;S.iv=99999}",[t,x,y]);pg.wait_for_timeout(150)
    def press(k,w=120):pg.keyboard.press(k);pg.wait_for_timeout(w)
    def ui():return E("(()=>{const u=BOV.S.sui;return u&&{st:u.st,sel:u.sel,n:u.n,len:u.len,txt:u.txt}})()")
    def talk_until(st,maxp=12):
        for _ in range(maxp):
            u=ui()
            if u is None:return False
            if u['st']==st:return True
            press('e',140)
        u=ui();return bool(u and u['st']==st)
    def open_shop(coins=60,own=[],hp=None):
        E("([c,own,hp])=>{BOV.start();const S=BOV.S;S.iv=99999;S.resc=1;S.met=1;S.coins=c;S.own=own;if(hp!=null)S.hp=hp}",[coins,own,hp])
        go('shop',120,100);press('e',200);talk_until('menu')
    def stage(i,item):E("([i,it])=>{BOV.S.r.stock[i]=it}",[i,item])
    # ---- generation + name
    ok=True;seen=set()
    for _ in range(40):
        t=E("(()=>{BOV.start();const rs=BOV.S.rs;return [rs.filter(r=>r.t=='shop').length,rs.filter(r=>r.t=='kidnap').length,rs[0].t,rs.filter(r=>r.t=='boss').length,rs.length,rs.find(r=>r.t=='kidnap').sk,rs.every(r=>r.t!='shop'&&r.t!='kidnap'||(r.clr&&r.open))]})()")
        ok&=t[0]==1 and t[1]==1 and t[2]=='start' and t[3]==1 and t[4]==12 and 1<=t[5]<=4 and t[6];seen.add(t[5])
    check(ok and seen=={1,2,3,4},'40 floors: exactly 1 shop + 1 kidnap room (never spawn/boss), 1-4 skeletons, both open/cleared')
    names=E("(()=>{const o=Math.random;const r=[];for(const v of [0,1/2048-1e-9,1/2048,0.5]){Math.random=()=>v;r.push(M.createState([{}]).kname)}Math.random=o;return r})()")
    check(names==['Aavarvd','Aavarvd','Isaac','Isaac'],'the shopkeeper is Isaac, but Aavarvd with a 1/2048 roll: %s'%names)
    cnt=E("(()=>{let a=0;for(let i=0;i<200000;i++){if(M.createState([{}]).kname=='Aavarvd')a++}return a})()");check(40<cnt<180,'over 200000 runs Aavarvd shows up about once per 2048 (%d, expected ~98)'%cnt)
    # ---- abandoned shop
    fresh();go('shop',120,100);st=E("({npc:BOV.S.npc,stock:BOV.S.r.stock||null,msgs:BOV.S.msg.map(m=>m.t)})")
    check(st['npc'] is None and st['stock'] is None and 'ABANDONED' in ' '.join(st['msgs']),'abandoned shop: no keeper, no stock')
    press('e');check(E("BOV.S.mode")=='play','E does nothing in the abandoned shop')
    pg.screenshot(path='/tmp/v_abandoned.png')
    # ---- kidnap room: bound shopkeeper is solid
    fresh();go('kidnap',120,150);n=E("BOV.S.npc");check(n and n['t']=='bound' and n['hp']==8,'bound shopkeeper has 8 hp: %s'%{k:n[k] for k in ('t','hp','mhp')})
    E("(()=>{const S=BOV.S;S.es=[];S.x=S.npc.x-34;S.y=S.npc.y})()");pg.keyboard.down('d');pg.wait_for_timeout(1200);pg.keyboard.up('d')
    x=E("BOV.S.x");nx=E("BOV.S.npc.x");check(x<nx-9 and x>nx-14,'the player cannot walk through him (stopped at x=%.1f, he is at %d)'%(x,nx))
    E("(()=>{const S=BOV.S;S.x=S.npc.x+6;S.y=S.npc.y})()");pg.keyboard.down('d');pg.wait_for_timeout(600);pg.keyboard.up('d');check(E("BOV.S.x")>E("BOV.S.npc.x")+10,'...but you can always walk out if you end up inside him')
    E("(()=>{const S=BOV.S;S.x=S.npc.x;S.y=S.npc.y+30})()");pg.keyboard.down('w');pg.wait_for_timeout(1200);pg.keyboard.up('w');check(E("BOV.S.y")>E("BOV.S.npc.y")+9,'also blocked from below (y=%.1f)'%E("BOV.S.y"))
    # ---- killable
    def shoot(n_shots,dmg=3):
        E("([n,d])=>{const S=BOV.S,t=S.npc;for(let i=0;i<n;i++)S.sh_.push({x:t.x-12,y:t.y,vx:120,vy:0,dmg:d,r:3,l:1,b:0,gen:0,h:[],ec:0,lt:0})}",[n_shots,dmg]);pg.wait_for_timeout(300)
    fresh();go('kidnap',120,150);E("BOV.S.es.forEach(e=>e.sp=0)");shoot(1);hp=E("BOV.S.npc.hp");check(hp==5 and not E("BOV.S.rs.find(r=>r.t=='kidnap').host"),'a hit hurts him (8 -> %s) and does not anger the skeletons'%hp)
    shoot(2);st=E("({dead:BOV.S.keeperDead,npc:BOV.S.npc,done:BOV.S.rs.find(r=>r.t=='kidnap').done,msg:BOV.S.msg.map(m=>m.t)})")
    check(st['dead']==1 and st['npc'] is None and st['done'] and any('KILLED' in m for m in st['msg']),'killing him: keeperDead=1, encounter over, toast %s'%st['msg'])
    press('e');E("BOV.rescue()");check(E("BOV.S.resc")==0,'he can no longer be rescued')
    E("()=>{BOV.S.rs.forEach(r=>{if(r.t!='shop'&&r.t!='boss')r.vis=true})}");go('boss',120,140);go('shop',120,100)
    st=E("({resc:BOV.S.resc,npc:BOV.S.npc,stock:BOV.S.r.stock||null,msgs:BOV.S.msg.map(m=>m.t)})")
    check(st['resc']==0 and st['npc'] is None and st['stock'] is None,'the shop stays closed forever (even after exploring everything): %s'%st['msgs'])
    press('e');check(E("BOV.S.mode")=='play','nobody to talk to')
    # ---- rescue (manual) = dialogue
    fresh();go('kidnap',120,150);E("(()=>{const S=BOV.S;S.es.forEach(e=>e.sp=0);S.x=120;S.y=86})()");pg.wait_for_timeout(120)
    hint=E("BOV.S.hint");check(hint and 'BOUND' in hint['a'] and 'UNTIE' in hint['b'],'prompt: %s / %s'%(hint['a'],hint['b']))
    press('e',250);st=E("({mode:BOV.S.mode,resc:BOV.S.resc,coins:BOV.S.coins,npc:BOV.S.npc,sk:BOV.S.es.filter(e=>e.t=='skel').length})")
    check(st['mode']=='shop' and st['resc']==1 and st['coins']==20 and st['npc'] is None,'untying: thank-you dialogue opens, +20 coins, he is gone from the room: %s'%st)
    pg.screenshot(path='/tmp/v_thanks.png')
    for _ in range(10):
        if E("BOV.S.mode")!='shop':break
        press('e',150)
    pg.wait_for_timeout(300);check(E("BOV.S.mode")=='play' and E("BOV.S.sui")==None,'pressing E through the 3 lines returns to the game')
    check(E("BOV.S.es.filter(e=>e.t=='skel').length")==0,'...and the skeletons crumble (no kills, no drops)')
    # ---- auto rescue
    fresh();E("()=>{BOV.S.rs.forEach(r=>{if(r.t!='shop'&&r.t!='boss')r.vis=true});BOV.S.rs.find(r=>r.t=='kidnap').vis=false}");go('boss',120,140)
    check(E("BOV.S.resc")==0,'no automatic rescue while a room is undiscovered')
    go('kidnap');st=E("({resc:BOV.S.resc,coins:BOV.S.coins,mode:BOV.S.mode})");check(st['resc']==1 and st['coins']==0 and st['mode']=='play','discovering everything else frees him: no coins, no dialogue')
    # ---- talking opens the UI
    open_shop(60)
    check(E("BOV.S.mode")=='shop' and ui()['st']=='menu','E next to Isaac opens the shop UI (menu)')
    fresh();E("()=>{const S=BOV.S;S.resc=1;S.coins=60}");go('shop',120,100);E("BOV.S.met=0");hint=E("BOV.S.hint");check(hint and hint['a']=='ISAAC' and '[E] TALK' in hint['b'],'prompt next to him: %s'%hint)
    E("BOV.S.x=30;BOV.S.y=140");pg.wait_for_timeout(150);press('e');check(E("BOV.S.mode")=='play','too far away: nothing happens')
    E("BOV.S.x=120;BOV.S.y=100");press('e',200);u=ui();n0=u['n'];pg.wait_for_timeout(300);u2=ui()
    check(u['st']=='say' and u2['n']>n0 and 'customer' in u['txt'],'first meeting: he greets you, text is typed out: "%s"'%u['txt'])
    E("(()=>{const S=BOV.S;S.x+=0;})()")
    x0=E("BOV.S.x");pg.keyboard.down('d');pg.wait_for_timeout(300);pg.keyboard.up('d');check(E("BOV.S.x")==x0,'the game is frozen while the UI is open (player cannot move)')
    press('e');u=ui();check(u['n']>=u['len'],'E finishes the typing first')
    talk_until('menu');check(ui()['st']=='menu','...and then advances to the menu')
    pg.screenshot(path='/tmp/v_menu.png')
    press('s');press('s');check(ui()['sel']==2,'menu cursor moves with S/W')
    press('w');check(ui()['sel']==1,'...')
    press('e',200);u=ui();check(u['st']=='say','Talk: he says something: "%s"'%u['txt'][:50]);talk_until('menu')
    press('w');press('e',200);check(ui()['st']=='buy' and E("BOV.S.r.stock.length")==5,'Buy: the 5-item list opens')
    pg.screenshot(path='/tmp/v_buy.png')
    press('s');press('s');check(ui()['sel']==2,'list cursor moves')
    press('Escape');check(ui()['st']=='menu','Esc goes back to the menu')
    press('s');press('s');press('e',200);bye=ui()['txt'];talk_until('menu',3)
    check(E("BOV.S.mode")=='play' and E("BOV.S.sui")==None,'Leave: goodbye line ("%s"), then the UI closes and the game resumes'%bye)
    open_shop(60);press('Escape',200);check(E("BOV.S.mode")=='play' or ui()['st']=='say','Esc in the menu also leaves')
    # ---- mouse
    open_shop(60);pg.mouse.move(170*4+10,(70+17)*4+10);pg.wait_for_timeout(150);check(ui()['sel']==1,'hovering a menu button selects it')
    pg.mouse.click(170*4+10,(70)*4+10);pg.wait_for_timeout(250);check(ui()['st']=='buy','clicking "Buy" opens the list')
    pg.mouse.move(60*4,(38+2*18)*4+20);pg.wait_for_timeout(150);check(ui()['sel']==2,'hovering a list row selects it')
    # ---- purchases through the UI
    open_shop(60);stage(0,{'k':'b','id':'chrono','price':14});press('e',200);press('e',200)   # Buy -> list (row 0) -> confirm
    check(ui()['st']=='confirm' and 'Chronos' in ui()['txt'] and '14' in ui()['txt'],'Yes/No confirmation: "%s"'%ui()['txt'])
    pg.screenshot(path='/tmp/v_confirm.png')
    press('e',250);talk_until('buy')
    check(E("BOV.S.own")==['chrono'] and E("BOV.S.coins")==46 and E("BOV.S.r.stock[0].sold") and ui()['st']=='buy' and E("BOV.S.mode")=='shop','Yes: Binding equipped, 14 coins paid, row sold out, back in the list')
    open_shop(60);stage(0,{'k':'b','id':'chrono','price':14});press('e',200);press('e',200);press('d');press('e',250)
    check(E("BOV.S.own")==[] and E("BOV.S.coins")==60,'"No" (second button): nothing bought, nothing charged')
    open_shop(5);stage(0,{'k':'b','id':'blood','price':12});press('e',200);press('e',200);press('e',250);talk_until('buy');check(E("BOV.S.own")==[] and E("BOV.S.coins")==5,"can't afford it: refused, no charge")
    open_shop(100,['twin']);stage(0,{'k':'b','id':'glass','price':12});press('e',200);press('e',200);press('e',250);u=ui();check('Twins' in u['txt'] and E("BOV.S.own")==['twin'] and E("BOV.S.coins")==100,'Shards vs Twins clash: "%s"'%u['txt'])
    full=['aegis','leech','hot','echo','frost']
    open_shop(100,full);stage(0,{'k':'b','id':'chrono','price':15});press('e',200);press('e',200);press('e',300)
    check(E("BOV.S.mode")=='pick' and pg.locator('text=REPLACE WHICH').is_visible() and E("BOV.S.coins")==100,'full loadout: the replace screen opens on top of the shop (visible), nothing charged yet')
    pg.screenshot(path='/tmp/v_replace.png')
    press('Escape',300);check(E("BOV.S.mode")=='shop' and E("BOV.S.coins")==100 and E("BOV.S.own")==full,'Esc: back in the shop UI, no charge')
    check(ui()['st'] in ('say','buy'),'...and Isaac reacts: "%s"'%ui()['txt'])
    talk_until('buy')
    press('e',200);press('e',250);pg.wait_for_timeout(200);press('2',300)
    own=E("BOV.S.own");check('chrono' in own and 'leech' not in own and len(own)==5 and E("BOV.S.coins")==85 and E("BOV.S.mode")=='shop','choosing a slot swaps it, charges 15 and returns to the shop UI: %s'%own)
    open_shop(100,hp=8);stage(0,{'k':'i','id':'heart','price':5});press('e',200);press('e',200);press('e',250);u=ui();check(E("BOV.S.coins")==100 and E("BOV.S.hp")==8,"Heart at full health is refused (\"%s\")"%u['txt'])
    open_shop(100,hp=3);stage(0,{'k':'i','id':'heart','price':5});press('e',200);press('e',200);press('e',250);check(E("BOV.S.hp")==5 and E("BOV.S.coins")==95,'Heart: +2 health for 5 coins')
    open_shop(100,hp=8);stage(0,{'k':'i','id':'vessel','price':22});press('e',200);press('e',200);press('e',300);check(E("BOV.S.mh")==10 and E("BOV.S.coins")==78,'Heart Container: max health 10')
    open_shop(100);stage(0,{'k':'i','id':'might','price':18});d0=E("M.volleyDamage(1)");press('e',200);press('e',200);press('e',300);check(abs(E("M.volleyDamage(1)")/d0-1.12)<1e-9,'Might Tonic: x1.12 damage')
    open_shop(100);stage(0,{'k':'i','id':'heart','price':5});E("BOV.S.r.stock[0].sold=1");press('e',200);press('e',200);u=ui();check(u['st']=='say' or 'gone' in u['txt'],'a sold-out row cannot be bought again')
    # ---- stock rules (150 generations)
    ex=E("M.BD.filter(b=>b.shop).map(b=>b.id)");check(sorted(ex)==['ascend','curse','pin','void'],'exclusives flagged: %s'%ex)
    bad=0;exSeen=set();regSeen=set();locked=False
    for i in range(150):
        r=E("(()=>{BOV.start();const S=BOV.S;S.resc=1;BOV.SV.w=%d;S.own=%s;const r=S.rs.find(r=>r.t=='shop');r.stock=null;M.enter(r,null);return r.stock})()"%(0 if i%2 else 1,"['glass']" if i%3==0 else "[]"))
        for s in r:
            if s['k']=='b':
                (exSeen if s['id'] in ex else regSeen).add(s['id'])
                if i%3==0 and s['id'] in ('glass','twin'):bad+=1
                if i%2 and s['id'] in ('pin','curse'):locked=True
        bad+=0 if len(r)==5 and sum(1 for s in r if s['k']=='b')==3 else 1
    check(bad==0 and not locked and len(exSeen)==4 and len(regSeen)>=10,'150 stocks: 3 Bindings + 2 items, no owned/clashing, locked exclusives absent, all 4 exclusives show up (%d), variety %d'%(len(exSeen),len(regSeen)))
    bad=0
    for _ in range(100):
        nm=E("(()=>{const S=BOV.S;S.own=[];S.es=[];S.mode='play';BOV.SV.w=3;M.pickScr();const n=[...document.querySelectorAll('.card b')].map(x=>x.textContent);document.getElementById('ov').style.display='none';S.mode='play';return n})()")
        bad+=sum(1 for n in nm if n in ('Binding of Rebound','Binding of Bugs','Binding of the Void','Binding of Ascension'))
    check(bad==0,'room rewards never offer the 4 shop exclusives')
    # ---- skeletons / coins
    fresh();go('kidnap',120,150);E("(()=>{const S=BOV.S;S.es.forEach(e=>e.sp=0);S.iv=0;S.hp=8;const e=S.es.find(e=>e.t=='skel');S.x=e.x;S.y=e.y})()");pg.wait_for_timeout(900);check(E("BOV.S.hp")==8,'neutral skeletons deal no contact damage')
    E("(()=>{const S=BOV.S;M.damageEnemy(S.es.find(e=>e.t=='skel'),0.1)})()");check(all(E("BOV.S.es.filter(e=>e.t=='skel').map(e=>e.host)")),'hitting a skeleton makes all hostile')
    fresh();go('boss');E("()=>{const S=BOV.S;S.es=[];S.cn=[];S.r.clr=false;S.r.open=false}")
    E("async()=>{const o=Math.random;Math.random=()=>0;const S=BOV.S;for(const t of ['skull','octo','spirit','mimic']){const e=M.mk(t,60,60);e.sp=0;e.hp=0;S.es.push(e)}await new Promise(r=>setTimeout(r,250));Math.random=o}");n=E("BOV.S.cn.length");check(n>=6,'enemies drop coins (%d)'%n)
    E("()=>{const S=BOV.S;S.x=60;S.y=60}");pg.wait_for_timeout(500);check(E("BOV.S.coins")>=6,'coins are collected by touching them (%d)'%E("BOV.S.coins"))
    # ---- map colours / HUD screenshot
    fresh();E("()=>{BOV.S.rs.forEach(r=>r.vis=true)}");go('shop',120,100);pg.screenshot(path='/tmp/v_map.png',clip={'x':600,'y':0,'width':360,'height':100})
    b.close()
check(not errs,'no page errors: %s'%errs[:3])
print('\n%d/%d passed'%(sum(res),len(res)));sys.exit(0 if all(res) else 1)
