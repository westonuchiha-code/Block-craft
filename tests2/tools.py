# Tools and breaking: the hit counts of the first version (bare hand, wooden and stone tools, wrong tools, rock that needs a
# pickaxe); breaking for real through the game's own breaking (timed in game seconds): stone by hand gives nothing, with a wooden
# pickaxe it gives cobblestone and the pickaxe wears by one; a worn-out pickaxe breaks; wear is saved.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 960, 540)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); }")
    hits = page.evaluate("""()=>{ const { hitsNeeded, itemOf } = TOOL_RULES;
        const block = k => game.blockByKey(k), t = k => k ? itemOf(k) : null;
        const cases = [['stone',null],['stone','wooden_pickaxe'],['stone','stone_pickaxe'],['stone','stone_shovel'],['dirt',null],['dirt','wooden_shovel'],
          ['dirt','stone_shovel'],['oak_log',null],['oak_log','stone_axe'],['iron_ore','wooden_pickaxe'],['iron_ore','stone_pickaxe'],['torch',null],['tall_grass','stone_axe'],['bedrock','stone_pickaxe']];
        return Object.fromEntries(cases.map(([b,k])=>[b+' / '+(k||'hand'), hitsNeeded(block(b), t(k))])); }""")
    want = {'stone / hand': 27, 'stone / wooden_pickaxe': 8, 'stone / stone_pickaxe': 6, 'stone / stone_shovel': 27, 'dirt / hand': 5,
            'dirt / wooden_shovel': 4, 'dirt / stone_shovel': 3, 'oak_log / hand': 8, 'oak_log / stone_axe': 5, 'iron_ore / wooden_pickaxe': 29,
            'iron_ore / stone_pickaxe': 8, 'torch / hand': 1, 'tall_grass / stone_axe': 1, 'bedrock / stone_pickaxe': float('inf')}
    r = {'hits': hits}
    # breaking for real: a stone block in the sky, broken by calling the game's breaking with steps of 0.05 game seconds
    brk = """(tool)=>{ const w=game.world, p=game.player, x=Math.floor(p.x)+2, y=170, z=Math.floor(p.z);
        w.setBlock(x,y,z,BLOCK.stone); if(tool){ game.inventory.assign(0, tool); } game.selected=0;
        game.target={x,y,z,id:BLOCK.stone,nx:0,ny:1,nz:0}; let t=0; const c0=game.inventory.count('cobblestone');
        while(w.getBlock(x,y,z)===BLOCK.stone && t<60){ game.updateBreaking(0.05,{attack:true}); t+=0.05; }
        return [+t.toFixed(2), game.inventory.count('cobblestone')-c0]; }"""
    r['by hand'] = page.evaluate(brk, None)
    page.evaluate("()=>{ game.inventory.add('wooden_pickaxe', 1); }")
    r['with wooden pickaxe'] = page.evaluate(brk, 'wooden_pickaxe')
    r['uses left'] = page.evaluate("()=>game.inventory.usesLeft('wooden_pickaxe')")
    page.evaluate("()=>{ game.inventory.uses('wooden_pickaxe')[0]=1; }")
    page.evaluate(brk, 'wooden_pickaxe')
    r['after wearing out'] = page.evaluate("()=>game.inventory.count('wooden_pickaxe')")
    r['wear saved'] = page.evaluate("""()=>{ const inv=game.inventory; inv.add('stone_axe',2); inv.uses('stone_axe')[0]=40;
        const back=TOOL_RULES.Inventory.from(JSON.parse(JSON.stringify(inv.toJSON()))); return [back.count('stone_axe'), back.usesLeft('stone_axe')]; }""")
    print(r, 'errors', errors[:3])
    ok = (hits == want and 6.6 <= r['by hand'][0] <= 6.9 and r['by hand'][1] == 0 and 1.9 <= r['with wooden pickaxe'][0] <= 2.1
          and r['with wooden pickaxe'][1] == 1 and r['uses left'] == [58, 59] and r['after wearing out'] == 0
          and r['wear saved'] == [2, [40, 131]] and not errors)
    print('TOOLS OK' if ok else 'TOOLS FAIL')
    b.close()
    sys.exit(0 if ok else 1)
