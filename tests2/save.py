# Saving: changes survive walking away (their chunk unloads) and coming back; Save and Quit, reload the page, load the world
# from the list: the blocks (and their light), where the player was, the time and the hotbar are all back; deleting the world
# removes it from the list.
from common import *
import sys

def wait(page, js, seconds=120):
    for _ in range(seconds * 2):
        if page.evaluate(js): return True
        page.wait_for_timeout(500)
    return False

with sync_playwright() as p:
    b, page, errors = open_game(p, 960, 540)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); }")
    r = {}
    # three glowstone blocks in the air over the spawn, a stone one, and a natural block taken away
    mark = page.evaluate("""()=>{ const w=game.world, p=game.player, x=Math.floor(p.x), z=Math.floor(p.z), y=150, g=w.generator;
        for(let k=0;k<3;k++) w.setBlock(x+k,y,z,BLOCK.glowstone); w.setBlock(x,y+2,z,BLOCK.stone);
        const h=g.column(x+5,z+5).h; w.setBlock(x+5,h,z+5,BLOCK.air);
        game.player.x+=2.5; game.player.flying=true; game.time=0.6; game.selected=4;
        game.inventory.add('oak_log', 7); game.inventory.add('torch', 3); game.inventory.assign(5, 'torch'); return [x,y,z,h]; }""")
    x, y, z, h = mark
    check = f"""()=>{{ const w=game.world; return [w.getBlock({x},{y},{z})===BLOCK.glowstone, w.getBlock({x}+2,{y},{z})===BLOCK.glowstone,
        w.getBlock({x},{y}+2,{z})===BLOCK.stone, w.getBlock({x}+5,{h},{z}+5)===BLOCK.air, (w.lighting.get({x},{y}+1,{z})&15)===14]; }}"""
    r['placed'] = page.evaluate(check)
    # walk away until the chunk is dropped, and come back
    page.evaluate(f"()=>{{ game.player.x={x}+800; }}")
    r['unloaded'] = wait(page, f"()=>!game.world.getChunk(Math.floor({x}/16), Math.floor({z}/16))")
    page.evaluate(f"()=>{{ game.player.x={x}+2.5; game.player.z={z}+0.5; game.player.y=152; }}")
    wait(page, f"()=>!!game.world.getChunk(Math.floor({x}/16), Math.floor({z}/16)) && !!game.world.getChunk(Math.floor({x}/16)+1, Math.floor({z}/16))")
    r['after coming back'] = page.evaluate(check)
    # save and quit, reload the page
    page.evaluate("()=>{ game.pause(); }")
    page.evaluate("async ()=>{ game.quitToTitle(); await game.saving; }")
    page.reload(); page.wait_for_timeout(1000)
    page.evaluate("async ()=>{ await game.openWorlds(); }")
    r['list'] = page.evaluate("()=>game.screens.active.menu.items.map(i=>i.label)")
    page.evaluate("()=>game.screens.active.menu.items[1].onPress()")           # the saved world
    page.evaluate("()=>game.screens.active.menu.items[0].onPress()")           # Play
    r['loaded'] = wait(page, "()=>game.state==='playing'", 180)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); }")
    wait(page, f"()=>!!game.world.getChunk(Math.floor({x}/16)+1, Math.floor({z}/16)) && !!game.world.getChunk(Math.floor(({x}+5)/16), Math.floor(({z}+5)/16))")
    r['after loading'] = page.evaluate(check)
    r['inventory'] = page.evaluate("()=>[game.inventory.count('oak_log'), game.inventory.count('torch'), game.inventory.hotbar[5], game.inventory.count('dirt')>0 || game.inventory.count('stone')>=0]")
    r['player, time, slot'] = page.evaluate(f"()=>[+(game.player.x-({x})).toFixed(1), Math.round(game.player.y), +game.time.toFixed(2), game.selected, game.player.flying]")
    # delete it
    page.evaluate("async ()=>{ game.quitToTitle(); await game.saving; await game.openWorlds(); }")
    page.evaluate("()=>game.screens.active.menu.items[1].onPress()")
    page.evaluate("()=>game.screens.active.menu.items[1].onPress()")           # Delete
    page.evaluate("()=>game.screens.active.menu.items[1].onPress()")           # Yes
    wait(page, "()=>game.screens.active?.el.querySelector('.heading')?.textContent==='Worlds'", 10)
    page.wait_for_timeout(500)
    r['list after delete'] = page.evaluate("()=>game.screens.active.menu.items.map(i=>i.label)")
    print(r)
    ok = (all(r['placed']) and r['unloaded'] and all(r['after coming back']) and r['list'] == ['New World', 'New World'] and r['loaded']
          and all(r['after loading']) and r['player, time, slot'][0] == 2.5 and r['player, time, slot'][2] >= 0.6 and r['player, time, slot'][3] == 4
          and r['player, time, slot'][4] is True and r['inventory'][:3] == [7, 3, 'torch'] and r['list after delete'] == ['New World'] and not errors)
    print('errors', errors[:3])
    print('SAVE OK' if ok else 'SAVE FAIL')
    b.close()
    sys.exit(0 if ok else 1)
