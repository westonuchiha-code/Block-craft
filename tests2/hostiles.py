# Hostile creatures: at night they spawn in the dark (on the surface; and in caves); one put down near the player notices, comes
# and bites; a flying player is left alone; a skeleton killed with a sword drops bones; a spider drops string and climbs a wall;
# a bat flies at the player; night creatures on the surface leave by day; they are tougher far from where the world began.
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
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; }; }""")
    r = {}
    # night: let them come (the player flying, so it is not attacked meanwhile)
    page.evaluate("()=>{ game.time=0.75; game.player.flying=true; game.player.y+=3; }")
    r['night spawns'] = until("()=>game.creatures.list.some(c=>c.k.night)", 120)
    r['night kinds'] = page.evaluate("()=>[...new Set(game.creatures.list.filter(c=>c.k.night).map(c=>c.kind))]")
    r['flying left alone'] = page.evaluate("()=>game.creatures.list.filter(c=>c.k.night).every(c=>c.angry<=0)")
    # a platform in the sky, no other creatures
    page.evaluate("""()=>{ game.creatures.clear(); game.creatures.trySpawn=()=>{}; const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-12;x<=x0+12;x++) for(let z=z0-12;z<=z0+12;z++) w.setBlock(x,y0-1,z,BLOCK.stone);
        for(let y=y0;y<y0+4;y++) for(let x=x0-3;x<=x0+3;x++) w.setBlock(x,y,z0+6,BLOCK.stone);        // a wall behind
        Object.assign(p,{x:x0+0.5,z:z0+0.5,y:y0,vx:0,vy:0,vz:0,flying:false}); window.__b=[x0,y0,z0]; game.vitals.safe=5; game.vitals.health=20; }""")
    page.wait_for_timeout(1000)
    page.evaluate("()=>{ const [x,y,z]=window.__b; game.creatures.add('zombie', x+0.5, y, z-7.5); }")
    r['zombie bites'] = until("()=>game.vitals.health<20", 40)
    r['zombie bite'] = page.evaluate("()=>20-game.vitals.health")
    page.evaluate("()=>{ game.creatures.clear(); game.vitals.health=20; }")
    # a skeleton, killed with a stone sword (16 health: 4 hits), drops bones
    page.evaluate("()=>{ const [x,y,z]=window.__b; const c=game.creatures.add('skeleton', x+0.5, y, z-1.8); c.k={...c.k, speed:0, run:0, aggro:0}; game.inventory.add('stone_sword'); game.selected=game.inventory.hotbar.indexOf('stone_sword'); }")
    page.evaluate("""()=>{ window.__aim=setInterval(()=>{ const p=game.player, c=game.creatures.list[0]; if(!c) return;
        const gap=Math.hypot(c.x-p.x, c.z-p.z); if(gap>2.2){ p.x += (c.x-p.x)/gap*(gap-2); p.z += (c.z-p.z)/gap*(gap-2); }
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+c.k.size[1]*0.5)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); }, 30); hold.attack=true; }""")
    r['skeleton killed'] = until("()=>game.creatures.list.length===0", 40)
    page.evaluate("()=>{ hold.attack=false; clearInterval(window.__aim); }")
    r['bones'] = page.evaluate("()=>game.inventory.count('bone')")
    # a spider at the foot of the wall, the player on top of it: it climbs
    page.evaluate("()=>{ const [x,y,z]=window.__b; const p=game.player; Object.assign(p,{x:x+0.5,y:y+4,z:z+6.5}); game.creatures.add('spider', x+0.5, y, z+3.5); game.vitals.health=20; }")
    r['spider climbed'] = until("()=>game.creatures.list[0] && game.creatures.list[0].y>201.5", 40)
    page.evaluate("()=>{ const c=game.creatures.list[0]; for(const [k,n] of game.creatures.hit(c, 100, c.x, c.z+1)) game.inventory.add(k,n); }")
    r['string'] = page.evaluate("()=>game.inventory.count('string')")
    # a bat flies at the player
    page.evaluate("()=>{ const [x,y,z]=window.__b; const p=game.player; Object.assign(p,{x:x+0.5,y:y,z:z+0.5}); game.vitals.health=20; game.creatures.add('bat', x+0.5, y+4, z-6.5); }")
    r['bat bites'] = until("()=>game.vitals.health<20", 40)
    page.evaluate("()=>game.creatures.clear()")
    # by day a night creature under the sky leaves
    page.evaluate("()=>{ const [x,y,z]=window.__b; game.time=0.25; const c=game.creatures.add('zombie', x+0.5, y, z-8.5); c.k={...c.k, aggro:0}; c.dayTime=39; }")
    r['left by day'] = until("()=>game.creatures.list.length===0", 20)
    # danger: the same kind far from the world's origin has more health and bite
    r['danger'] = page.evaluate("()=>{ const a=game.creatures.add('zombie', 10, 300, 10), b=game.creatures.add('zombie', 1400, 300, 10); const out=[a.level,a.health,a.bite,b.level,b.health,b.bite]; game.creatures.clear(); return out; }")
    print(r, 'errors', errors[:3])
    ok = (r['night spawns'] and r['flying left alone'] and r['zombie bites'] and r['zombie bite'] == 4 and r['skeleton killed'] and 1 <= r['bones'] <= 3
          and r['spider climbed'] and 1 <= r['string'] <= 3 and r['bat bites'] and r['left by day'] and r['danger'] == [0, 22, 4, 3, 45, 7] and not errors)
    print('HOSTILES OK' if ok else 'HOSTILES FAIL')
    b.close()
    sys.exit(0 if ok else 1)
