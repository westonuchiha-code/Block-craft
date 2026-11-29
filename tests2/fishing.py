# Fishing at the lake near the spawn point: cast with the rod (the bobber floats on the water), a fish bites, hook it, and play
# the catch mini-game with a simple automatic player (lift the zone towards the fish): a raw fish arrives and the rod wears by
# one. A second fish, with the button left alone, gets away. Waiting times are shortened for the test.
from common import *
from PIL import Image
import io, sys
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    def until(js, seconds=60):
        for _ in range(seconds * 4):
            if page.evaluate(js): return True
            page.wait_for_timeout(250)
        return False
    # scripted controls: hold.* each frame; 'auto' plays the mini-game
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold);
        game.input.state=s; hold.usePressed=false; }; }""")
    lake = page.evaluate("""()=>{ const g=game.world.generator, p=game.player;
      for(let r=8;r<300;r+=3) for(let a=0;a<48;a++){ const x=Math.round(p.x+Math.cos(a/7.64)*r), z=Math.round(p.z+Math.sin(a/7.64)*r);
        let n=0; for(let dx=-4;dx<=4;dx+=2) for(let dz=-4;dz<=4;dz+=2) if(g.column(x+dx,z+dz).h<52) n++; if(n>=25) return [x,z]; } return null; }""")
    # stand in the air beside the lake's middle, looking down at the water a few blocks off
    page.evaluate(f"""()=>{{ const p=game.player; p.x={lake[0]}-6.5; p.z={lake[1]}+0.5; p.y=62; p.flying=true; p.vx=p.vy=p.vz=0; p.yaw=-Math.PI/2; p.pitch=-0.45;
        game.inventory.add('fishing_rod'); game.selected=game.inventory.hotbar.indexOf('fishing_rod'); game.fishing.waitRange=[1,2]; }}""")
    until("()=>game.world.isAreaLoaded(game.player.x, game.player.z, 3)")
    r = {}
    page.evaluate("()=>{ hold.usePressed=true; }")                                  # cast
    r['floating'] = until("()=>game.fishing.state==='floating'", 30)
    r['on water'] = page.evaluate("()=>{ const f=game.fishing.pos; return game.world.getBlock(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z))===BLOCK.water; }")
    r['bite'] = until("()=>game.fishing.state==='bite'", 30)
    shots = [Image.open(io.BytesIO(page.screenshot()))]
    # hook it, and play: lift the zone towards the fish, allowing for its speed (decided every 1/60 s step of the catch)
    # (the fish that bit is swapped for a perch, an easy one: this test is about the mechanics; balance is checked on its own)
    page.evaluate("()=>{ game.fishing.fish = TOOL_RULES.itemOf('raw_perch').fish; hold.usePressed=true; game.fishing.autoplay = g => g.fishAt > g.zone + g.zoneSize/2 + g.zoneSpeed*0.18; }")
    r['hooked'] = until("()=>game.fishing.state==='reeling'", 10)
    page.wait_for_timeout(1500)
    r['mini-game shown'] = page.evaluate("()=>document.getElementById('fishGame').classList.contains('open')")
    shots.append(Image.open(io.BytesIO(page.screenshot())))
    r['caught'] = until("()=>game.inventory.list('food').length>0 || game.fishing.state==='idle'", 120) and page.evaluate("()=>game.inventory.list('food').length>0")
    r['fish'] = page.evaluate("()=>game.inventory.list('food')")
    r['rod uses'] = page.evaluate("()=>game.inventory.usesLeft('fishing_rod')")
    # a second one, left alone: it gets away
    page.evaluate("()=>{ game.fishing.autoplay=null; hold.use=false; hold.usePressed=true; }")
    until("()=>game.fishing.state==='bite'", 40)
    page.evaluate("()=>{ hold.usePressed=true; }")
    until("()=>game.fishing.state==='reeling'", 10)
    r['got away'] = until("()=>game.fishing.state==='idle'", 120) and page.evaluate("()=>game.inventory.list('food').reduce((n,k)=>n+game.inventory.count(k),0)") == 1
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H)); sheet.paste(shots[0], (0, 0)); sheet.paste(shots[1], (W, 0)); sheet.save(S + 'fishing.png')
    print(r, 'errors', errors[:3])
    ok = (r['floating'] and r['on water'] and r['bite'] and r['hooked'] and r['mini-game shown'] and r['caught'] and len(r['fish']) == 1
          and r['fish'] == ['raw_perch'] and r['rod uses'] == [63, 64] and r['got away'] and not errors)
    print('FISHING OK' if ok else 'FISHING FAIL')
    b.close()
    sys.exit(0 if ok else 1)
