# The furnace, armour and beds: iron ore and coal smelt into iron ingots at a furnace (and make an iron sword); 24 leather make a
# full set of leather armour, worn from the Armour tab (7 protection), which turns a zombie's 4-point bite into 3 and wears by
# one; a bed made of planks and plant fibre: at night with a zombie near, no sleep; without, sleep until dawn; dying, wake there.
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
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; hold.usePressed=false; };
        game.creatures.trySpawn=()=>{}; game.creatures.clear(); const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-8;x<=x0+8;x++) for(let z=z0-8;z<=z0+8;z++) w.setBlock(x,y0-1,z,BLOCK.stone);
        Object.assign(p,{x:x0+0.5,z:z0+0.5,y:y0,vx:0,vy:0,vz:0,flying:false,yaw:0,pitch:0}); window.__b=[x0,y0,z0]; game.vitals.safe=5;
        w.setBlock(x0+2,y0,z0,BLOCK.furnace); const inv=game.inventory; inv.add('iron_ore',3); inv.add('coal',3); inv.add('stick',1); inv.add('leather',24); inv.add('oak_planks',3); inv.add('plant_fibre',3); }""")
    page.wait_for_timeout(1500)
    make = """(key)=>{ const s=game.screens.active; while(!s.crafting) s.nav('tabNext'); let i=s.recipes.findIndex(r=>r.out[0]===key); while(s.focus<i) s.nav('down'); while(s.focus>i) s.nav('up'); s.nav('confirm'); }"""
    page.evaluate("()=>game.openInventory()")
    for _ in range(3): page.evaluate(make, 'iron_ingot')
    page.evaluate(make, 'iron_sword')
    for k in ['leather_head', 'leather_chest', 'leather_legs', 'leather_feet', 'bed']: page.evaluate(make, k)
    r = {'made': page.evaluate("()=>['iron_ingot','iron_sword','leather_head','leather_chest','leather_legs','leather_feet','bed','leather','iron_ore'].map(k=>game.inventory.count(k))")}
    # wear it all from the Armour tab
    page.evaluate("""()=>{ const s=game.screens.active; while(s.tab!==3) s.nav('tabNext'); for(let i=0;i<4;i++){ s.focus=0; s.nav('confirm'); } }""")
    page.screenshot(path='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/armour_tab.png')
    r['protection'] = page.evaluate("()=>game.inventory.armourPoints")
    page.evaluate("()=>game.screens.active.close()")
    page.evaluate("()=>{ const [x,y,z]=window.__b; game.vitals.health=20; game.creatures.add('zombie', x+0.5, y, z-4.5); }")
    until("()=>game.vitals.health<20", 30)
    r['bite with armour'] = page.evaluate("()=>20-game.vitals.health")
    r['armour worn'] = page.evaluate("()=>game.inventory.worn.map(w=>w&&w.uses)")
    page.wait_for_timeout(1000)
    # the bed: placed beside the player, used at night with the zombie still here
    page.evaluate("()=>{ game.time=0.75; }"); page.wait_for_timeout(1500)          # (let the sky turn to night first)
    page.evaluate("""()=>{ const [x,y,z]=window.__b; const w=game.world; w.setBlock(x,y,z-2,BLOCK.bed);
        game.target={x,y,z:z-2,id:BLOCK.bed,nx:0,ny:1,nz:0,distance:2}; game.updatePlacing(0.1,{use:true,usePressed:true}); }""")
    r['sleep refused'] = page.evaluate("()=>game.state")
    page.evaluate("()=>{ game.creatures.clear(); const [x,y,z]=window.__b; game.placeTimer=0; game.target={x,y,z:z-2,id:BLOCK.bed,nx:0,ny:1,nz:0,distance:2}; game.updatePlacing(0.1,{use:true,usePressed:true}); }")
    r['sleeping'] = page.evaluate("()=>game.state")
    until("()=>game.state==='playing'", 10)
    r['woke at'] = page.evaluate("()=>[+game.time.toFixed(2), game.record.bed]")
    # die: wake at the bed
    page.evaluate("()=>{ game.vitals.hurt(100); }")
    until("()=>game.state==='dead'", 10)
    page.evaluate("()=>game.screens.active.menu.items[0].onPress()")
    until("()=>game.state==='playing'", 120)
    r['respawned at bed'] = page.evaluate("()=>{ const [x,y,z]=window.__b; const p=game.player; return Math.hypot(p.x-(x+0.5), p.z-(z-2+0.5)) < 1 && Math.abs(p.y-(y+1))<1.5; }")
    print(r, 'errors', errors[:3])
    ok = (r['made'] == [1, 1, 1, 1, 1, 1, 1, 0, 0] and r['protection'] == 7 and r['bite with armour'] == 3 and r['armour worn'][1] == 99
          and r['sleep refused'] == 'playing' and r['sleeping'] == 'sleeping' and r['woke at'][0] == 0.02 and r['woke at'][1] is not None
          and r['respawned at bed'] and not errors)
    print('ARMOUR AND BEDS OK' if ok else 'ARMOUR AND BEDS FAIL')
    b.close()
    sys.exit(0 if ok else 1)
