# Farming: a hoe tills grass (wet beside water, dry away from it); wheat seeds and a carrot are planted; crops grow only on wet
# soil (growth sped up for the test): the wheat ripens, the carrot on dry soil waits until a bucket scooped from the pool waters
# it; ripe wheat gives wheat and seeds, an unripe crop gives its seed back; fish stew at the cooking table gives the bucket back.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 960, 540)
    start_world(page, 12345)
    page.evaluate("""()=>{ game.input.update=()=>{}; game.input.state=game.input.emptyState(); game.creatures.trySpawn=()=>{}; game.creatures.clear();
        const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-10;x<=x0+10;x++) for(let z=z0-10;z<=z0+10;z++){ w.setBlock(x,y0-2,z,BLOCK.stone); w.setBlock(x,y0-1,z,BLOCK.grass); }
        w.setBlock(x0+2,y0-1,z0-2,BLOCK.water);                                            // a little pool
        Object.assign(p,{x:x0+0.5,z:z0+0.5,y:y0,vx:0,vy:0,vz:0,flying:false}); window.__b=[x0,y0,z0]; game.vitals.safe=5;
        const inv=game.inventory; inv.add('wooden_hoe'); inv.add('wheat_seeds',2); inv.add('carrot',1); inv.add('wood_bucket'); }""")
    page.wait_for_timeout(1500)
    use = """([key, x, y, z, kind])=>{ const g=game; g.selected=g.inventory.hotbar.indexOf(key); if(g.selected<0){ g.inventory.assign(8,key); g.selected=8; }
        g.target={x,y,z,id:g.world.getBlock(x,y,z),nx:0,ny:1,nz:0,distance:2}; g.placeTimer=0;
        if(kind==='eat') g.updateEating(0.05,{use:true,usePressed:true}); else g.updatePlacing(0.05,{use:true,usePressed:true}); }"""
    blk = "([x,y,z])=>game.world.getBlock(x,y,z)"
    x0, y0, z0 = page.evaluate("()=>window.__b")
    wet, dry = (x0 + 2, y0 - 1, z0), (x0 - 8, y0 - 1, z0)
    page.evaluate(use, ['wooden_hoe', *wet, 'place']); page.evaluate(use, ['wooden_hoe', *dry, 'place'])
    ids = page.evaluate("()=>[BLOCK.tilled_soil_wet, BLOCK.tilled_soil, BLOCK.wheat_0, BLOCK.wheat_7, BLOCK.carrot_0, BLOCK.carrot_3]")
    r = {'tilled': [page.evaluate(blk, list(wet)) == ids[0], page.evaluate(blk, list(dry)) == ids[1]]}
    page.evaluate(use, ['wheat_seeds', *wet, 'place'])
    page.evaluate(use, ['carrot', *dry, 'eat'])                                         # aimed at soil: planted, not eaten
    r['planted'] = [page.evaluate(blk, [wet[0], wet[1] + 1, wet[2]]) == ids[2], page.evaluate(blk, [dry[0], dry[1] + 1, dry[2]]) == ids[4], page.evaluate("()=>game.inventory.count('carrot')")]
    fast = "()=>{ for(const k of game.farming.growing.keys()) game.farming.growing.set(k, 0.01); }"
    for _ in range(12): page.evaluate(fast); page.wait_for_timeout(1300)
    r['after growing'] = [page.evaluate(blk, [wet[0], wet[1] + 1, wet[2]]) == ids[3], page.evaluate(blk, [dry[0], dry[1] + 1, dry[2]]) == ids[4]]
    # scoop water from the pool (look at it), pour it on the dry soil
    page.evaluate(f"""()=>{{ const p=game.player; p.yaw=Math.atan2(-({x0}+2.5-p.x), -({z0}-1.5-p.z)); p.pitch=Math.atan2(({y0}-0.5)-p.eyeY, Math.hypot({x0}+2.5-p.x, {z0}-1.5-p.z)); }}""")
    page.evaluate(use, ['wood_bucket', x0 + 2, y0 - 1, z0 - 2, 'place'])
    r['scooped'] = page.evaluate("()=>[game.inventory.count('water_bucket'), game.inventory.count('wood_bucket')]")
    page.evaluate(use, ['water_bucket', *dry, 'place'])
    r['watered'] = page.evaluate(blk, list(dry)) == ids[0]
    for _ in range(6): page.evaluate(fast); page.wait_for_timeout(1300)
    r['carrot grew'] = page.evaluate(blk, [dry[0], dry[1] + 1, dry[2]]) == ids[5]
    # harvest: ripe wheat; a fresh, unripe crop
    page.evaluate(f"()=>game.breakBlock({wet[0]},{wet[1] + 1},{wet[2]})")
    r['wheat harvest'] = page.evaluate("()=>[game.inventory.count('wheat'), game.inventory.count('wheat_seeds')]")
    page.evaluate(use, ['wheat_seeds', *wet, 'place'])
    page.evaluate(f"()=>game.breakBlock({wet[0]},{wet[1] + 1},{wet[2]})")
    r['unripe gives seed'] = page.evaluate("()=>game.inventory.count('wheat_seeds')") >= 1
    page.evaluate("async ()=>{ await game.saveNow(); }")
    r['saved'] = page.evaluate("()=>typeof game.record.farming==='object'")
    # fish stew: the bucket comes back
    page.evaluate(f"""()=>{{ game.world.setBlock({x0}-2,{y0},{z0},BLOCK.cooking_table); const inv=game.inventory; inv.add('raw_perch'); inv.add('potato'); inv.add('onion'); inv.add('water_bucket');
        game.openInventory(); const s=game.screens.active; while(!s.crafting) s.nav('tabNext'); let i=s.recipes.findIndex(r=>r.out[0]==='fish_stew'); while(s.focus<i) s.nav('down'); s.nav('confirm'); s.close(); }}""")
    r['stew'] = page.evaluate("()=>[game.inventory.count('fish_stew'), game.inventory.count('water_bucket'), game.inventory.count('wood_bucket')]")
    print(r, 'errors', errors[:3])
    ok = (r['tilled'] == [True, True] and r['planted'] == [True, True, 0] and r['after growing'] == [True, True] and r['scooped'] == [1, 0]
          and r['watered'] and r['carrot grew'] and r['wheat harvest'][0] == 1 and r['unripe gives seed'] and r['saved'] and r['stew'][0] == 1
          and r['stew'][1] == 0 and r['stew'][2] >= 1 and not errors)
    print('FARMING OK' if ok else 'FARMING FAIL')
    b.close()
    sys.exit(0 if ok else 1)
