# Pictures of sun shadows, each with shadows on and then off: a test structure on a stone platform in the sky (a pillar, an arch,
# a canopy of leaves), and trees on open ground in the morning sun.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); }")
    shots = []
    def settle():
        for _ in range(120):
            page.wait_for_timeout(1000)
            if page.evaluate("()=>game.world.isAreaLoaded(game.player.x, game.player.z, 5) && game.renderer.isAreaMeshed(Math.floor(game.player.x/16), Math.floor(game.player.z/16), 4) && !game.world.arrived.length"): break
        page.wait_for_timeout(1500)
    def both(js):
        page.evaluate("()=>{ const p=game.player, g=game.world.generator; p.flying=true; " + js + " }"); settle()
        for q in ['high', 'off']:
            page.evaluate(f"()=>{{ game.settings.shadows='{q}'; game.renderer.applySettings(game.settings); }}"); page.wait_for_timeout(1500)
            shots.append(Image.open(io.BytesIO(page.screenshot())))
        page.evaluate("()=>{ game.settings.shadows='high'; game.renderer.applySettings(game.settings); }")
    # the test structure
    page.evaluate("""()=>{ const w=game.world, x0=Math.floor(game.player.x), z0=Math.floor(game.player.z), y=200, S=BLOCK.stone;
      for(let x=x0-14;x<=x0+14;x++) for(let z=z0-14;z<=z0+14;z++) w.setBlock(x,y-1,z,BLOCK.grass);
      for(let k=0;k<7;k++) w.setBlock(x0-6,y+k,z0-4,S);                                   // a pillar
      for(let k=0;k<5;k++){ w.setBlock(x0,y+k,z0-6,S); w.setBlock(x0+6,y+k,z0-6,S); }       // an arch
      for(let x=x0;x<=x0+6;x++) w.setBlock(x,y+5,z0-6,S);
      for(let x=x0-2;x<=x0+3;x++) for(let z=z0+2;z<=z0+6;z++) w.setBlock(x,y+6,z,BLOCK.oak_leaves);   // a leaf canopy on a post
      for(let k=0;k<6;k++) w.setBlock(x0,y+k,z0+4,BLOCK.oak_log);
      window.__base=[x0,y,z0]; }""")
    both("const [x0,y,z0]=window.__base; p.x=x0+0.5; p.z=z0+20.5; p.y=y+14; p.yaw=0.15; p.pitch=-0.55; game.time=0.31;")
    both("p.x=-60.5; p.z=40.5; p.y=g.column(-61,40).h+22; p.yaw=-0.8; p.pitch=-0.5; game.time=0.32;")
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H * 2)); [sheet.paste(im, ((i % 2) * W, (i // 2) * H)) for i, im in enumerate(shots)]
    sheet.save(S + 'shadows.png'); print('errors', errors[:3]); b.close()
