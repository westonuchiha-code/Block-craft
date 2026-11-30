# Villages: the nearest village has its people out, one for each house, dressed for their job; talking to the smith opens the
# shop: buy a stone pickaxe with gold, sell iron ore for gold; a guard only talks; the cleric mends wounds for 10 gold; at night
# the villagers go home.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    def until(js, seconds=60):
        for _ in range(seconds * 4):
            if page.evaluate(js): return True
            page.wait_for_timeout(250)
        return False
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; hold.usePressed=false; }; game.time=0.28; }""")
    v = page.evaluate("""()=>{ const V=game.world.generator.villages; let best=null; for(let rx=-2;rx<=2;rx++) for(let rz=-2;rz<=2;rz++){ const v=V.villageInRegion(rx,rz); if(v && (!best || Math.hypot(v.cx,v.cz)<Math.hypot(best.cx,best.cz))) best=v; }
        window.__v=best; const p=game.player; Object.assign(p,{x:best.cx+3.5,z:best.cz+3.5,y:best.g+1,flying:false,vx:0,vy:0,vz:0}); game.vitals.safe=5; return [best.cx,best.cz,best.houses.length]; }""")
    r = {'village': v}
    r['villagers out'] = until("()=>game.creatures.list.filter(c=>c.kind==='villager').length===window.__v.houses.length", 120)
    r['jobs'] = sorted(page.evaluate("()=>game.creatures.list.filter(c=>c.kind==='villager').map(c=>c.job)"))
    talk = """(job)=>{ const c=game.creatures.list.find(c=>c.kind==='villager' && c.job===job); if(!c) return false; const p=game.player;
        c.state='idle'; c.timer=999; c.k={...c.k, speed:0}; const w=game.world;
        const free=(x,z)=>[0,1].every(dy=>!w.isSolid(Math.floor(x),Math.floor(c.y)+dy,Math.floor(z)));
        const spot=[[1.6,0],[-1.6,0],[0,1.6],[0,-1.6],[1.2,1.2],[-1.2,-1.2]].find(([dx,dz])=>free(c.x+dx,c.z+dz)) || [1.6,0];
        p.x=c.x+spot[0]; p.z=c.z+spot[1]; p.y=c.y; p.flying=true;
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+1.2)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); window.hold.usePressed=true; return true; }"""
    page.evaluate("()=>{ game.inventory.add('gold', 100); game.inventory.add('iron_ore', 2); }")
    page.evaluate(talk, 'blacksmith')
    r['shop open'] = until("()=>game.state==='trading'", 10)
    if not r['shop open']: print('debug', page.evaluate("()=>{ const p=game.player, c=game.creatures.list.find(c=>c.job==='blacksmith'); const h=game.creatures.hitTest({x:p.x,y:p.eyeY,z:p.z}, p.lookDirection(), 4, true); return JSON.stringify({c:[c.x,c.y,c.z], p:[p.x,p.y,p.z,p.eyeY], h:h&&[h.creature.kind,h.distance], t:game.target&&[game.target.id,game.target.distance], st:game.state}); }")); sys.exit(1)
    r['title'] = page.evaluate("()=>document.querySelector('.screen.trade .heading')?.textContent")
    page.screenshot(path='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/shop.png')
    page.evaluate("()=>{ const s=game.screens.active; const i=s.rows.findIndex(r=>r.key==='stone_pickaxe'); while(s.focus<i) s.nav('down'); s.nav('confirm'); }")
    r['bought'] = page.evaluate("()=>[game.inventory.count('stone_pickaxe'), game.inventory.count('gold')]")
    page.evaluate("()=>{ const s=game.screens.active; s.nav('tabNext'); const i=s.rows.findIndex(r=>r.key==='iron_ore'); while(s.focus<i) s.nav('down'); s.nav('confirm'); }")
    r['sold'] = page.evaluate("()=>[game.inventory.count('iron_ore'), game.inventory.count('gold')]")
    page.evaluate("()=>game.screens.active.close()")
    page.wait_for_timeout(800)
    page.evaluate(talk, 'guard')
    page.wait_for_timeout(1500)
    r['guard talks'] = page.evaluate("()=>[game.state, document.getElementById('toast').textContent]")
    page.evaluate("()=>{ game.vitals.health=12; }")
    page.evaluate(talk, 'cleric')
    until("()=>game.state==='trading'", 10)
    page.evaluate("()=>{ const s=game.screens.active; s.focus=0; s.nav('confirm'); }")
    r['healed'] = page.evaluate("()=>[game.vitals.health, game.inventory.count('gold'), document.querySelector('.screen.trade .greeting').textContent]")
    page.evaluate("()=>game.screens.active.close()")
    # night: they go home
    page.evaluate("()=>{ game.time=0.75; for(const c of game.creatures.list) if(c.kind==='villager'){ c.k={...game.creatures.list[0].k.constructor===Object ? c.k : c.k}; c.k=Object.assign({}, c.k, {speed:1.3}); } }")
    r['gone home'] = until("()=>game.creatures.list.filter(c=>c.kind==='villager').filter(c=>c.indoors).length >= Math.ceil(window.__v.houses.length/2)", 90)
    print(r, 'errors', errors[:3])
    ok = (r['villagers out'] and r['shop open'] and 'Smith' in (r['title'] or '') and r['bought'] == [1, 65] and r['sold'] == [1, 69]
          and r['guard talks'][0] == 'playing' and 'Guard' in r['guard talks'][1] and r['healed'][0] == 20 and r['healed'][1] == 59
          and r['gone home'] and not errors)
    print('VILLAGES OK' if ok else 'VILLAGES FAIL')
    b.close()
    sys.exit(0 if ok else 1)
