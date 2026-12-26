"""Compare the original archive to the working tree in deterministic browser frames."""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from zipfile import ZipFile
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
updated = sys.argv[1] if len(sys.argv)>1 else "http://localhost:8000"
with TemporaryDirectory() as tmp, ZipFile(root.parent / "binding.zip") as source, sync_playwright() as pw:
    for name in source.namelist():
        if name.startswith(("binding/src/", "binding/assets/", "binding/styles/")) or name in ("binding/index.html","binding/favicon.ico"):
            source.extract(name, tmp)
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *args): pass
        def copyfile(self, source, outputfile):
            try: super().copyfile(source, outputfile)
            except (BrokenPipeError, ConnectionResetError): pass  # browser cancels music on close
    class ComparisonServer(ThreadingHTTPServer):
        request_queue_size = 128
    server = ComparisonServer(("127.0.0.1",0), partial(QuietHandler, directory=str(Path(tmp)/"binding")))
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch()
    pages=[]
    for base in [f"http://127.0.0.1:{server.server_port}",updated]:
        page=browser.new_page(viewport={"width":960,"height":800})
        page.route("https://fonts.googleapis.com/**",lambda route:route.fulfill(content_type="text/css",body=""))
        page.add_init_script("window.requestAnimationFrame=()=>0")
        page.goto(base+"/?debug")
        page.wait_for_selector("[data-act=start]")
        page.evaluate("document.fonts.ready")
        pages.append(page)
    for scene in ["start","fight","effects","boss","kidnap","shop","menu","buy"]:
        frames=[]
        for page in pages:
            frames.append(page.evaluate("""async scene=>{
              const {g,draw}=await import('/src/renderer.js');
              let seed=13579;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
              BOV.start();const s=BOV.S;Object.assign(s,{t:3,hp:4.5,coins:17,y:105});
              if(scene==='effects'){
                BOV.goto('fight');s.own=['aegis','watch','thunder','chrono'];s.sh=1;s.thR=1;s.chT=2;s.rev=1;
                s.bh=[{x:70,y:90,t:1,l:3}];s.arc=[{t:.1,pts:[{x:90,y:80},{x:140,y:90}]}];
                s.sh_=[{x:90,y:40,r:3}];s.pk=[{x:150,y:80}];s.es.forEach(e=>{e.sp=0;e.mk=2});
              }else if(['menu','buy'].includes(scene)){
                s.resc=1;BOV.goto('shop');BOV.talk();s.sui.st=scene;s.sui.n=999;s.sui.sel=0;
              }else BOV.goto(scene);
              if(scene==='boss'){s.tel=[{x:68,y:110,t:.5,l:.9}];s.fx=[{x:160,y:95,t:.25}]}
              s.msg=[];s.gl=0;s.shake=0;s.mode='pick';g.reset();seed=24680;draw();
              return document.getElementById('c').toDataURL();
            }""",scene))
        assert frames[0]==frames[1],scene
        print("PASS original Floor I canvas pixels",scene)
    browser.close()
    server.shutdown()
    server.server_close()
