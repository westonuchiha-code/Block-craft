# Survival: a 10-block fall hurts 7; hunger takes saturation then food; with full food you heal; eating a fish takes 1.6 s and
# fills 2; under water you drown after 10 s; at 0 food you starve, but only down to 1 point. Dying puts everything carried in a
# sack (the inventory is emptied, the sack is saved); respawn gives full health; walking into the sack gives it all back.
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
    # a stone platform in the sky; drop the player 10 blocks onto it
    page.evaluate("""()=>{ const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-3;x<=x0+3;x++) for(let z=z0-3;z<=z0+3;z++) w.setBlock(x,y0-1,z,BLOCK.stone);
        Object.assign(p,{x:x0+0.5,z:z0+0.5,y:y0,vx:0,vy:0,vz:0,flying:false}); window.__base=[x0,y0,z0]; }""")
    page.wait_for_timeout(3000)                                                     # (falls do not count for 2 s after arriving)
    page.evaluate("()=>{ const p=game.player; p.y=210; p.vy=0; game.vitals.health=20; game.vitals.fallTop=210; }")   # (as if it had stepped off a ledge at 210)
    until("()=>game.player.onGround && game.player.y < 201")
    page.wait_for_timeout(500)
    r['after 10-block fall'] = page.evaluate("()=>game.vitals.health")
    r['hunger'] = page.evaluate("""()=>{ const v=game.vitals; v.saturation=5; v.food=20; v.exhaustion=0; v.exhaust(8); v.tick(0.01,{y:200,onGround:true}); const a=[v.saturation,v.food];
        v.exhaust(16); v.tick(0.01,{y:200,onGround:true}); return [a, [v.saturation, v.food]]; }""")
    page.evaluate("()=>{ const v=game.vitals; v.health=13; v.food=20; v.saturation=5; v.regenTimer=0; }")
    page.wait_for_timeout(6000)
    r['healed'] = page.evaluate("()=>game.vitals.health")
    # eat a perch
    page.evaluate("()=>{ game.vitals.food=10; game.inventory.add('raw_perch',1); game.selected=game.inventory.hotbar.indexOf('raw_perch'); hold.use=true; }")
    until("()=>game.inventory.count('raw_perch')===0", 30)
    page.evaluate("()=>{ hold.use=false; }")
    r['after eating'] = page.evaluate("()=>game.vitals.food")
    r['drown and starve'] = page.evaluate("""()=>{ const V=game.vitals.constructor, v=new V(), at={y:50,onGround:true,headUnder:true};
        for(let t=0;t<12;t+=0.05) v.tick(0.05, at); const drowned=v.health; const s=new V(); s.food=0; s.saturation=0;
        for(let t=0;t<200;t+=0.05) s.tick(0.05,{y:50,onGround:true}); return [drowned, s.health]; }""")
    # die with things in the bag
    page.evaluate("()=>{ game.inventory.add('cobblestone',12); game.inventory.add('wooden_pickaxe',1); game.inventory.uses('wooden_pickaxe')[0]=30; game.vitals.hurt(100); }")
    until("()=>game.state==='dead'", 20)
    r['dead'] = page.evaluate("()=>[game.state, game.screens.active?.el.querySelector('.heading')?.textContent, game.inventory.counts.size, game.sacks.list.length, game.sacks.list[0]?.counts.cobblestone]")
    page.evaluate("async ()=>{ await game.saving; }")
    r['sack saved'] = page.evaluate("()=>game.record.sacks.length")
    sack = page.evaluate("()=>[game.sacks.list[0].x, game.sacks.list[0].y, game.sacks.list[0].z]")
    page.evaluate("()=>game.screens.active.menu.items[0].onPress()")                # Respawn
    r['respawned'] = until("()=>game.state==='playing'", 120) and page.evaluate("()=>[game.vitals.health, game.vitals.food]")
    page.evaluate("()=>{ game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; }; }")
    page.evaluate(f"()=>{{ const p=game.player; Object.assign(p,{{x:{sack[0]},y:{sack[1]}-0.5,z:{sack[2]},vx:0,vy:0,vz:0,flying:true}}); }}")
    r['got it back'] = until("()=>game.sacks.list.length===0", 30) and page.evaluate("()=>[game.inventory.count('cobblestone'), game.inventory.usesLeft('wooden_pickaxe')]")
    print(r, 'errors', errors[:3])
    ok = (r['after 10-block fall'] == 13 and r['hunger'] == [[3, 20], [0, 19]] and r['healed'] >= 14 and r['after eating'] == 12
          and r['drown and starve'][0] == 16 and r['drown and starve'][1] == 1
          and r['dead'] == ['dead', 'You died', 0, 1, 12] and r['sack saved'] == 1 and r['respawned'] == [20, 20]
          and r['got it back'] == [12, [30, 59]] and not errors)
    print('SURVIVAL OK' if ok else 'SURVIVAL FAIL')
    b.close()
    sys.exit(0 if ok else 1)
