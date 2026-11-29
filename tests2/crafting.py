# Crafting from the inventory screen's Crafting tab: logs -> planks -> sticks; coal + stick -> torches; fibre -> string;
# sticks + string -> fishing rod; a recipe without its ingredients makes nothing. The first make is by simulated controller,
# the rest through the screen's own navigation. Also: coal ore drops coal, tall grass sometimes drops plant fibre.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 1920, 1080)
    page.evaluate("""()=>{ window.__pad={buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],mapping:'standard',connected:true,id:'test'};
      navigator.getGamepads=()=>[window.__pad]; window.press=(i,ms=200)=>{ __pad.buttons[i].pressed=true; setTimeout(()=>__pad.buttons[i].pressed=false, ms); }; }""")
    start_world(page, 12345)
    def until(js, seconds=20):
        for _ in range(seconds * 7):
            if page.evaluate(js): return True
            page.wait_for_timeout(150)
        return False
    def step(button, cond):                                                 # hold the button until it has done its job, then let go
        page.evaluate(f"()=>{{ __pad.buttons[{button}].pressed=true; }}")      # (frames are slow here: a short press can fall between two)
        ok = until(cond)
        page.evaluate(f"()=>{{ __pad.buttons[{button}].pressed=false; }}")
        page.wait_for_timeout(1500)                                         # a frame or two with it up, before the next press
        return ok
    r = {}
    page.evaluate("()=>{ game.inventory.add('oak_log', 2); game.inventory.add('coal', 1); game.inventory.add('plant_fibre', 6); }")
    step(3, "()=>game.state==='inventory'")                                   # Y
    S = "game.screens.active"
    r['crafting tab'] = step(4, f"()=>{S}.crafting")                          # LB from Blocks wraps round to Crafting
    r['first recipe'] = page.evaluate(f"()=>{S}.recipes[{S}.focus].out[0]")
    r['planks by A'] = step(0, "()=>game.inventory.count('oak_planks')===4")   # A: make
    page.screenshot(path='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/crafting_screen.png')
    make = """(key)=>{ const s=game.screens.active; let i=s.recipes.findIndex(r=>r.out[0]===key); while(s.focus<i) s.nav('down'); while(s.focus>i) s.nav('up'); s.nav('confirm'); }"""
    page.evaluate(make, 'oak_planks')
    page.evaluate(make, 'stick')
    page.evaluate(make, 'stick')
    page.evaluate(make, 'torch')
    page.evaluate(make, 'string'); page.evaluate(make, 'string')
    page.evaluate(make, 'fishing_rod')
    counts = "()=>Object.fromEntries(['oak_log','oak_planks','stick','coal','torch','plant_fibre','string','fishing_rod','wooden_pickaxe'].map(k=>[k,game.inventory.count(k)]))"
    r['after'] = page.evaluate(counts)
    page.evaluate(make, 'wooden_pickaxe')                                      # needs 3 planks (have 4) and 2 sticks (have 4): makes one (8 sticks made, 1 torch, 3 rod)
    page.evaluate(make, 'stone_pickaxe')                                       # no cobblestone: nothing
    r['after tools'] = page.evaluate(counts)
    r['torch on hotbar'] = page.evaluate("()=>game.inventory.hotbar.includes('torch')")
    page.screenshot(path='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/crafting_after.png')
    step(1, "()=>game.state==='playing'")
    # drops: coal ore gives coal; tall grass gives fibre about a third of the time
    r['drops'] = page.evaluate("""()=>{ const w=game.world, p=game.player, x=Math.floor(p.x), z=Math.floor(p.z), y=180; const before=game.inventory.count('coal');
        w.setBlock(x,y,z,BLOCK.coal_ore); game.breakBlock(x,y,z); let fibre=0; const f0=game.inventory.count('plant_fibre');
        for(let i=0;i<200;i++){ w.setBlock(x,y,z,BLOCK.tall_grass); game.breakBlock(x,y,z); } return [game.inventory.count('coal')-before, game.inventory.count('plant_fibre')-f0]; }""")
    print(r, 'errors', errors[:3])
    a, t = r['after'], r['after tools']
    ok = (r['crafting tab'] and r['first recipe'] == 'oak_planks' and r['planks by A']
          and a == {'oak_log': 0, 'oak_planks': 4, 'stick': 4, 'coal': 0, 'torch': 4, 'plant_fibre': 0, 'string': 0, 'fishing_rod': 1, 'wooden_pickaxe': 0}
          and t['wooden_pickaxe'] == 1 and t['oak_planks'] == 1 and t['stick'] == 2 and r['torch on hotbar']
          and r['drops'][0] == 1 and 40 <= r['drops'][1] <= 100 and not errors)
    print('CRAFTING OK' if ok else 'CRAFTING FAIL')
    b.close()
    sys.exit(0 if ok else 1)
