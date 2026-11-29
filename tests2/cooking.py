# Cooking: make a cooking table (8 cobblestone + 1 planks); away from it, grilling a fish is refused ("Needs a cooking table
# nearby"); next to it, a raw trout grills into a Grilled Trout, and 2 raw fish and a stick make a Fish Skewer. A grilled fish
# fills 5 (raw: 2).
from common import *
import sys
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1920, 1080)
    start_world(page, 12345)
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; };
        const inv=game.inventory; inv.add('cobblestone',8); inv.add('oak_planks',1); inv.add('raw_trout',3); inv.add('stick',1);
        const p=game.player; Object.assign(p,{y:180,flying:true,vx:0,vy:0,vz:0}); }""")
    make = """(key)=>{ const s=game.screens.active; let i=s.recipes.findIndex(r=>r.out[0]===key); while(s.focus<i) s.nav('down'); while(s.focus>i) s.nav('up'); s.nav('confirm'); return document.querySelector('.inv-detail .needs')?.textContent; }"""
    count = "(k)=>game.inventory.count(k)"
    r = {}
    page.evaluate("()=>{ game.openInventory(); const s=game.screens.active; while(!s.crafting) s.nav('tabNext'); }")   # the Crafting tab
    r['away: needs'] = page.evaluate(make, 'grilled_trout')
    r['away: grilled'] = page.evaluate(count, 'grilled_trout')
    page.evaluate(make, 'cooking_table')
    r['table made'] = page.evaluate(count, 'cooking_table')
    page.evaluate("()=>game.screens.active.close()")
    # set it down beside the player, and open the inventory again
    page.evaluate("()=>{ const p=game.player; game.world.setBlock(Math.floor(p.x)+2, Math.floor(p.y), Math.floor(p.z), BLOCK.cooking_table); game.inventory.take('cooking_table'); }")
    page.evaluate("()=>{ game.openInventory(); const s=game.screens.active; while(!s.crafting) s.nav('tabNext'); }")
    r['stations'] = page.evaluate("()=>[...game.screens.active.stations]")
    r['near: says'] = page.evaluate(make, 'grilled_trout')
    page.screenshot(path=S + 'cooking.png')
    page.evaluate(make, 'fish_skewer')
    r['made'] = page.evaluate("()=>[game.inventory.count('grilled_trout'), game.inventory.count('fish_skewer'), game.inventory.count('raw_trout'), game.inventory.count('stick')]")
    page.evaluate("()=>game.screens.active.close()")
    # eat the grilled trout
    page.evaluate("()=>{ game.vitals.food=10; game.selected=game.inventory.hotbar.indexOf('grilled_trout'); hold.use=true; }")
    for _ in range(80):
        if page.evaluate(count, 'grilled_trout') == 0: break
        page.wait_for_timeout(250)
    page.evaluate("()=>{ hold.use=false; }")
    r['food after eating'] = page.evaluate("()=>game.vitals.food")
    print(r, 'errors', errors[:3])
    ok = ('Needs a cooking table nearby' in (r['away: needs'] or '') and r['away: grilled'] == 0 and r['table made'] == 1
          and r['stations'] == ['cooking_table'] and 'At the cooking table' in (r['near: says'] or '') and r['made'] == [1, 1, 0, 0]
          and r['food after eating'] == 15 and not errors)
    print('COOKING OK' if ok else 'COOKING FAIL')
    b.close()
    sys.exit(0 if ok else 1)
