# Pictures of a village: the nearest one to the spawn point, from above, and from its plaza looking at the houses.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); game.time=0.28; }")
    v = page.evaluate("""()=>{ const V=game.world.generator.villages; let best=null; for(let rx=-2;rx<=2;rx++) for(let rz=-2;rz<=2;rz++){ const v=V.villageInRegion(rx,rz); if(v && (!best || Math.hypot(v.cx,v.cz)<Math.hypot(best.cx,best.cz))) best=v; } return [best.cx, best.g, best.cz, best.houses[0].door]; }""")
    print('village', v)
    shots = []
    def view(js):
        page.evaluate("()=>{ const p=game.player; p.flying=true; " + js + " }")
        for _ in range(90):
            page.wait_for_timeout(1000)
            if page.evaluate("()=>game.world.isAreaLoaded(game.player.x, game.player.z, 4) && game.renderer.isAreaMeshed(Math.floor(game.player.x/16), Math.floor(game.player.z/16), 3)"): break
        page.wait_for_timeout(2000)
        shots.append(Image.open(io.BytesIO(page.screenshot())))
    cx, g, cz, door = v
    view(f"p.x={cx + 0.5}; p.z={cz + 38.5}; p.y={g + 30}; p.yaw=0; p.pitch=-0.6;")
    import math
    yaw = math.atan2(-(door[0] - cx - 3), -(door[2] - cz - 3))
    view(f"p.x={cx + 3.5}; p.z={cz + 3.5}; p.y={g + 1.2}; p.yaw={yaw}; p.pitch=-0.05;")
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H)); [sheet.paste(im, (i * W, 0)) for i, im in enumerate(shots)]
    sheet.save(S + 'village.png'); print('errors', errors[:3]); b.close()
