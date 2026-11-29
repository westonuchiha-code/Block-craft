# Creatures: wildlife spawns on its own near the spawn point (by day), and fish in schools at the lake. On a stone platform in
# the sky: a deer killed with a stone sword (two hits) gives venison; a boar hit once with a bare hand charges and bites; a rabbit
# that is hit runs away.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 960, 540)
    start_world(page, 12345)
    def until(js, seconds=60):
        for _ in range(seconds * 4):
            if page.evaluate(js): return True
            page.wait_for_timeout(250)
        return False
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; hold.attackPressed=false; }; game.time=0.3; }""")
    r = {}
    r['land animals spawned'] = until("()=>game.creatures.list.some(c=>c.kind!=='fish')", 90)
    r['kinds near spawn'] = page.evaluate("()=>[...new Set(game.creatures.list.map(c=>c.kind))]")
    # the lake: fish
    page.evaluate("""()=>{ const g=game.world.generator, p=game.player;
      for(let r=8;r<300;r+=3) for(let a=0;a<48;a++){ const x=Math.round(p.x+Math.cos(a/7.64)*r), z=Math.round(p.z+Math.sin(a/7.64)*r);
        let n=0; for(let dx=-4;dx<=4;dx+=2) for(let dz=-4;dz<=4;dz+=2) if(g.column(x+dx,z+dz).h<52) n++; if(n>=25){ Object.assign(p,{x:x+0.5,z:z+0.5,y:60,flying:true}); return; } } }""")
    r['fish spawned'] = until("()=>game.creatures.count('fish')>=3", 90)
    r['fish in water'] = page.evaluate("()=>game.creatures.list.filter(c=>c.kind==='fish').every(c=>game.world.getBlock(Math.floor(c.x),Math.floor(c.y),Math.floor(c.z))===BLOCK.water)")
    # the platform
    page.evaluate("""()=>{ game.creatures.clear(); game.creatures.trySpawn=()=>{}; const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-12;x<=x0+12;x++) for(let z=z0-12;z<=z0+12;z++) w.setBlock(x,y0-1,z,BLOCK.grass);
        Object.assign(p,{x:x0+0.5,z:z0+0.5,y:y0,vx:0,vy:0,vz:0,flying:false,yaw:0,pitch:-0.25}); window.__b=[x0,y0,z0]; game.vitals.safe=5; }""")
    page.wait_for_timeout(1500)
    look = "()=>{ const p=game.player, c=game.creatures.list[0]; if(!c) return; p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+c.k.size[1]*0.5)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); }"
    page.evaluate("()=>{ const [x,y,z]=window.__b; const c=game.creatures.add('deer', x+0.5, y, z-1.8); c.k={...c.k, speed:0, run:0, shy:false}; game.inventory.add('stone_sword'); game.selected=game.inventory.hotbar.indexOf('stone_sword'); }")
    page.evaluate("""()=>{ window.__aim=setInterval(()=>{ const p=game.player, c=game.creatures.list[0]; if(!c) return;
        const gap=Math.hypot(c.x-p.x, c.z-p.z); if(gap>2.2){ p.x += (c.x-p.x)/gap*(gap-2); p.z += (c.z-p.z)/gap*(gap-2); }      /* step after it, as a player would */
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+c.k.size[1]*0.5)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); }, 30); hold.attack=true; }""")
    r['deer killed'] = until("()=>game.creatures.count('deer')===0", 30)
    page.evaluate("()=>{ hold.attack=false; }")
    r['venison'] = page.evaluate("()=>game.inventory.count('raw_venison')")
    r['sword wear'] = page.evaluate("()=>game.inventory.usesLeft('stone_sword')")
    # a boar: one punch, then it charges and bites
    page.evaluate("()=>{ const [x,y,z]=window.__b; game.creatures.add('boar', x+0.5, y, z-1.8); game.inventory.hotbar[game.selected]=null; game.vitals.health=20; }")
    page.wait_for_timeout(500)
    page.evaluate("()=>{ hold.attack=true; }")
    until("()=>game.creatures.list[0]?.angry>0", 15)
    page.evaluate("()=>{ hold.attack=false; clearInterval(window.__aim); }")
    r['boar angry'] = page.evaluate("()=>game.creatures.list[0]?.angry>0")
    r['bitten'] = until("()=>game.vitals.health<20", 20)
    page.evaluate("()=>game.creatures.clear()")
    # a rabbit, hit: runs off
    page.evaluate("()=>{ const [x,y,z]=window.__b; const c=game.creatures.add('rabbit', x+0.5, y, z-2); game.creatures.hit(c, 1, game.player.x, game.player.z); }")
    r['rabbit flees'] = page.evaluate("()=>game.creatures.list[0].state")
    page.wait_for_timeout(3000)
    r['rabbit distance'] = page.evaluate("()=>{ const c=game.creatures.list[0], p=game.player; return c ? +Math.hypot(c.x-p.x,c.z-p.z).toFixed(1) : null; }")
    print(r, 'errors', errors[:3])
    ok = (r['land animals spawned'] and r['fish spawned'] and r['fish in water'] and r['deer killed'] and r['venison'] >= 1
          and r['sword wear'] == [129, 131] and r['boar angry'] and r['bitten'] and r['rabbit flees'] == 'flee'
          and (r['rabbit distance'] or 0) > 4 and not errors)
    print('CREATURES OK' if ok else 'CREATURES FAIL')
    b.close()
    sys.exit(0 if ok else 1)
